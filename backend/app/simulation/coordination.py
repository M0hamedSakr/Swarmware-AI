"""Stateful, deterministic multi-robot movement and cell coordination."""

from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass, field
from datetime import datetime, timezone
import re
from threading import RLock
from uuid import uuid4

from app.algorithms.allocation_problem import PRIORITY_RANK, evaluate_assignment, prepare_problem
from app.algorithms import astar, bfs, dfs
from app.algorithms.search_types import Coordinate, SearchGrid
from app.models.optimization import (
    OptimizationRequest,
    OptimizationTask,
    OptimizerParameters,
    TaskPriority,
    TaskStatus,
)
from app.models.analytics import AnalyticsResponse, AnalyticsTimelinePoint, SimulationRunAnalytics
from app.analytics_service import build_run_analytics, scenario_id_for
from app.analytics_store import comparison_records
from app.models.pathfinding import GridCoordinate, PathfindingAlgorithm
from app.models.simulation import (
    RobotExecutionPhase,
    RobotExecutionState,
    SimulationStartRequest,
    SimulationStateResponse,
    SimulationStatus,
    SimulationTask,
)
from app.models.warehouse import CellType, RobotStatus, WarehouseGridState


SEARCHERS = {
    PathfindingAlgorithm.ASTAR: astar.search,
    PathfindingAlgorithm.BFS: bfs.search,
    PathfindingAlgorithm.DFS: dfs.search,
}
MOVE_PHASES = {
    RobotExecutionPhase.MOVING_TO_PICKUP,
    RobotExecutionPhase.MOVING_TO_DROPOFF,
}


@dataclass(slots=True)
class RobotRuntime:
    phase: RobotExecutionPhase = RobotExecutionPhase.AVAILABLE
    carrying_task_id: str | None = None
    resume_phase: RobotExecutionPhase | None = None
    waiting_ticks: int = 0
    planned_path: list[Coordinate] = field(default_factory=list)
    delivered_count: int = 0
    distance_travelled: int = 0
    total_wait_ticks: int = 0
    busy_ticks: int = 0
    blocked_attempts: int = 0


@dataclass(slots=True)
class SimulationSession:
    simulation_id: str
    warehouse: WarehouseGridState
    tasks: list[SimulationTask]
    initial_warehouse: WarehouseGridState
    initial_tasks: list[SimulationTask]
    runtimes: dict[str, RobotRuntime]
    pathfinding_algorithm: PathfindingAlgorithm
    allocation_algorithm: str
    optimizer_parameters: OptimizerParameters
    speed_ms: int
    status: SimulationStatus = SimulationStatus.RUNNING
    tick: int = 0
    distance_travelled: int = 0
    collision_holds: int = 0
    path_searches: int = 0
    completed_task_count: int = 0
    reserved_cells: list[Coordinate] = field(default_factory=list)
    events: list[str] = field(default_factory=list)
    event_log: list[str] = field(default_factory=list)
    scenario_id: str = ""
    run_id: str = ""
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    task_assigned_ticks: dict[str, int] = field(default_factory=dict)
    task_durations_by_robot: dict[str, list[float]] = field(default_factory=dict)
    task_completion_durations: dict[str, tuple[str, float]] = field(default_factory=dict)
    timeline: list[dict] = field(default_factory=list)
    event_records: list[dict] = field(default_factory=list)


class SimulationNotFoundError(LookupError):
    pass


class SimulationConflictError(RuntimeError):
    pass


class SimulationCoordinator:
    """Owns in-memory sessions and serializes every state transition."""

    def __init__(self) -> None:
        self._sessions: dict[str, SimulationSession] = {}
        self._last_session_id: str | None = None
        self._historical_runs: list[SimulationRunAnalytics] = []
        self._historical_task_durations: dict[str, dict[str, tuple[str, float]]] = {}
        self._task_store: dict[str, SimulationTask] = {}
        self._task_store_initialized = False
        self._deleted_task_ids: set[str] = set()
        self._lock = RLock()

    def initialize_task_queue(self, tasks: list[SimulationTask]) -> list[SimulationTask]:
        """Seed the process-local task queue once, then return its canonical contents."""
        with self._lock:
            if not self._task_store_initialized:
                self._task_store = {
                    task.id: task.model_copy(deep=True)
                    for task in tasks
                    if task.id not in self._deleted_task_ids
                }
                self._task_store_initialized = True
            return [task.model_copy(deep=True) for task in self._task_store.values()]

    def create_task(self, task: SimulationTask) -> SimulationTask:
        with self._lock:
            if task.id in self._task_store:
                raise SimulationConflictError(f"Task {task.id} already exists.")
            if task.status != TaskStatus.PENDING or task.assigned_robot_id is not None:
                raise SimulationConflictError("New tasks must be Pending and unassigned.")
            self._deleted_task_ids.discard(task.id)
            self._task_store[task.id] = task.model_copy(deep=True)
            self._task_store_initialized = True
            return self._task_store[task.id].model_copy(deep=True)

    def update_task(
        self,
        task_id: str,
        *,
        pickup_location: str,
        dropoff_location: str,
        priority: TaskPriority,
    ) -> SimulationTask:
        with self._lock:
            task = self._task_store.get(task_id)
            if task is None:
                task = next(
                    (item for session in self._sessions.values() for item in session.tasks if item.id == task_id),
                    None,
                )
            if task is None:
                raise SimulationNotFoundError(f"Task {task_id} was not found in the current task queue.")
            self._ensure_task_not_active(task_id)

            update = {
                "pickup_location": pickup_location,
                "dropoff_location": dropoff_location,
                "priority": priority,
            }
            updated = task.model_copy(update=update)
            self._task_store[task_id] = updated.model_copy(deep=True)
            self._task_store_initialized = True
            for session in self._sessions.values():
                current = next((item for item in session.tasks if item.id == task_id), None)
                if current:
                    session.tasks = [current.model_copy(update=update) if item.id == task_id else item for item in session.tasks]
                    session.initial_tasks = [item.model_copy(update=update) if item.id == task_id else item for item in session.initial_tasks]
                    session.scenario_id = scenario_id_for(session.warehouse, session.tasks)
            return updated.model_copy(deep=True)

    def delete_task(
        self,
        task_id: str,
        simulation_id: str | None = None,
    ) -> tuple[list[SimulationTask], SimulationStateResponse | None]:
        with self._lock:
            selected_session = self._get_session(simulation_id) if simulation_id else None
            stored_task = self._task_store.get(task_id)
            session_tasks = [
                task
                for session in self._sessions.values()
                for task in session.tasks
                if task.id == task_id
            ]
            if stored_task is None and not session_tasks:
                raise SimulationNotFoundError(f"Task {task_id} was not found in the current task queue.")

            task_to_check = stored_task or session_tasks[0]
            self._ensure_task_not_active(task_id, task_to_check)

            matching_ids = re.compile(rf"(?<![A-Za-z0-9_-]){re.escape(task_id)}(?![A-Za-z0-9_-])")
            for session in self._sessions.values():
                matching_task = next((task for task in session.tasks if task.id == task_id), None)
                if matching_task is None:
                    continue

                completion_ticks = [
                    int(event["tick"])
                    for event in session.event_records
                    if event.get("task_id") == task_id
                    and event.get("kind") == "completion"
                ]
                if matching_task.status == TaskStatus.COMPLETED:
                    completion_robots = {
                        event.get("robot_id")
                        for event in session.event_records
                        if event.get("task_id") == task_id
                        and event.get("kind") == "completion"
                        and event.get("robot_id")
                    }
                    completion_tick = min(completion_ticks, default=None)
                    if completion_tick is not None:
                        for point in session.timeline:
                            if point["tick"] >= completion_tick:
                                point["completed_tasks"] = max(0, point["completed_tasks"] - 1)
                    completed_duration = session.task_completion_durations.pop(task_id, None)
                    if completed_duration:
                        robot_id, duration = completed_duration
                        completion_robots.add(robot_id)
                        durations = session.task_durations_by_robot.get(robot_id, [])
                        if duration in durations:
                            durations.remove(duration)
                    for robot_id in completion_robots:
                        runtime = session.runtimes.get(robot_id)
                        if runtime:
                            runtime.delivered_count = max(0, runtime.delivered_count - 1)

                session.tasks = [task for task in session.tasks if task.id != task_id]
                session.initial_tasks = [task for task in session.initial_tasks if task.id != task_id]
                session.task_assigned_ticks.pop(task_id, None)
                session.event_records = [
                    event for event in session.event_records if event.get("task_id") != task_id
                ]
                session.events = [message for message in session.events if not matching_ids.search(message)]
                session.event_log = [message for message in session.event_log if not matching_ids.search(message)]
                session.completed_task_count = sum(
                    task.status == TaskStatus.COMPLETED for task in session.tasks
                )
                if not session.tasks and not any(robot.current_task_id for robot in session.warehouse.robots):
                    session.status = SimulationStatus.COMPLETED
                session.scenario_id = scenario_id_for(session.warehouse, session.tasks)

            self._task_store.pop(task_id, None)
            self._deleted_task_ids.add(task_id)
            self._remove_task_from_historical_analytics(task_id)
            updated_session = self._response(selected_session) if selected_session else None
            return [task.model_copy(deep=True) for task in self._task_store.values()], updated_session

    def filter_deleted_tasks(self, request: OptimizationRequest) -> OptimizationRequest:
        """Keep stale optimizer requests from recommending a task already deleted from the queue."""
        with self._lock:
            remaining = [task for task in request.tasks if task.id not in self._deleted_task_ids]
            return request.model_copy(update={"tasks": remaining}, deep=True)

    def _ensure_task_not_active(
        self,
        task_id: str,
        task_record: SimulationTask | None = None,
    ) -> None:
        if task_record and task_record.status in (TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS):
            raise SimulationConflictError(
                f"Task {task_id} is active (Assigned or In Progress) and cannot currently be deleted or edited."
            )
        for session in self._sessions.values():
            task = next((item for item in session.tasks if item.id == task_id), None)
            robot_owns_task = any(robot.current_task_id == task_id for robot in session.warehouse.robots)
            if (task and task.status in (TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS)) or robot_owns_task:
                raise SimulationConflictError(
                    f"Task {task_id} is active (Assigned or In Progress) and cannot currently be deleted or edited."
                )

    def _remove_task_from_historical_analytics(self, task_id: str) -> None:
        for index, run in enumerate(self._historical_runs):
            task_events = [event for event in run.events if event.task_id == task_id]
            durations = self._historical_task_durations.get(run.run_id, {})
            completed_duration = durations.pop(task_id, None)
            if not task_events and completed_duration is None:
                continue
            was_completed = completed_duration is not None or any(event.kind == "completion" for event in task_events)
            was_assigned = was_completed or any(event.kind == "assignment" for event in task_events)
            completed = max(0, run.completed_tasks - int(was_completed))
            active = max(0, run.active_tasks - int(was_assigned and not was_completed))
            pending = max(0, run.pending_tasks - int(not was_assigned and not was_completed))
            total = max(0, run.task_total - 1)
            completion_event = next((event for event in task_events if event.kind == "completion"), None)
            completed_robot_id = (
                completed_duration[0]
                if completed_duration
                else completion_event.robot_id if completion_event else None
            )
            robot_durations: dict[str, list[float]] = {}
            for robot_id, duration in durations.values():
                robot_durations.setdefault(robot_id, []).append(duration)
            robots = [
                robot.model_copy(update={
                    "completed_tasks": max(0, robot.completed_tasks - int(robot.robot_id == completed_robot_id and was_completed)),
                    "average_task_seconds": (
                        sum(robot_durations[robot.robot_id]) / len(robot_durations[robot.robot_id])
                        if robot_durations.get(robot.robot_id)
                        else None
                    ),
                })
                for robot in run.robots
            ]
            all_durations = [duration for _robot_id, duration in durations.values()]
            busy_robot_ticks = sum(robot.utilization * run.tick for robot in run.robots)
            self._historical_runs[index] = run.model_copy(update={
                "events": [event for event in run.events if event.task_id != task_id],
                "completed_tasks": completed,
                "active_tasks": active,
                "pending_tasks": pending,
                "task_total": total,
                "completion_rate": completed / total if total else 0.0,
                "robots": robots,
                "average_task_completion_seconds": (
                    sum(all_durations) / len(all_durations) if all_durations else None
                ),
                "average_efficiency": (
                    sum(robot.completed_tasks for robot in robots) * 100 / busy_robot_ticks
                    if busy_robot_ticks else 0.0
                ),
            })

    def _sync_task_store(self, tasks: list[SimulationTask]) -> None:
        self._task_store = {
            task.id: task.model_copy(deep=True)
            for task in tasks
            if task.id not in self._deleted_task_ids
        }
        self._task_store_initialized = True

    def start(self, request: SimulationStartRequest) -> SimulationStateResponse:
        with self._lock:
            requested_tasks = [
                task.model_copy(deep=True)
                for task in request.tasks
                if task.id not in self._deleted_task_ids
            ]
            filtered_deleted_tasks = len(requested_tasks) != len(request.tasks)
            warehouse, tasks, runtimes = self._normalize_initial_state(
                request.warehouse.model_copy(deep=True),
                requested_tasks,
            )
            session_id = str(uuid4())
            session = SimulationSession(
                simulation_id=session_id,
                warehouse=warehouse,
                tasks=tasks,
                initial_warehouse=warehouse.model_copy(deep=True),
                initial_tasks=deepcopy(tasks),
                runtimes=runtimes,
                pathfinding_algorithm=request.pathfinding_algorithm,
                allocation_algorithm=request.allocation_algorithm,
                optimizer_parameters=request.optimizer_parameters.model_copy(deep=True),
                speed_ms=request.speed_ms,
                scenario_id=(
                    scenario_id_for(warehouse, tasks)
                    if filtered_deleted_tasks
                    else request.scenario_id or scenario_id_for(warehouse, tasks)
                ),
                run_id=str(uuid4()),
                task_durations_by_robot={robot.id: [] for robot in warehouse.robots},
            )
            if tasks and all(task.status in (TaskStatus.COMPLETED, TaskStatus.FAILED) for task in tasks):
                session.status = SimulationStatus.COMPLETED
            session.completed_task_count = sum(task.status == TaskStatus.COMPLETED for task in tasks)
            session.events = ["Simulation started; synchronized movement is ready."]
            self._record(session, session.events)
            session.timeline.append({
                "tick": 0, "elapsed_seconds": 0.0, "completed_tasks": session.completed_task_count,
                "distance_travelled": 0, "waiting_seconds": 0.0,
            })
            self._sessions[session_id] = session
            self._last_session_id = session_id
            self._sync_task_store(session.tasks)
            # Keep the prototype's in-memory store bounded if many runs are started.
            while len(self._sessions) > 20:
                oldest_id = next(iter(self._sessions))
                if oldest_id == self._last_session_id:
                    break
                self._sessions.pop(oldest_id, None)
            return self._response(session)

    def get_state(self, simulation_id: str | None = None) -> SimulationStateResponse:
        with self._lock:
            session = self._get_session(simulation_id)
            return self._response(session)

    def analytics(self) -> AnalyticsResponse:
        with self._lock:
            current = [build_run_analytics(session) for session in self._sessions.values()]
            pathfinding, allocation = comparison_records()
            return AnalyticsResponse(
                current_runs=current,
                historical_runs=list(self._historical_runs),
                pathfinding_comparisons=pathfinding,
                allocation_comparisons=allocation,
            )

    def pause(self, simulation_id: str) -> SimulationStateResponse:
        with self._lock:
            session = self._get_session(simulation_id)
            if session.status == SimulationStatus.RUNNING:
                session.status = SimulationStatus.PAUSED
                self._record(session, ["Simulation paused."])
            return self._response(session)

    def resume(self, simulation_id: str) -> SimulationStateResponse:
        with self._lock:
            session = self._get_session(simulation_id)
            if session.status == SimulationStatus.COMPLETED:
                raise SimulationConflictError("A completed simulation must be reset before it can resume.")
            session.status = SimulationStatus.RUNNING
            self._record(session, ["Simulation resumed."])
            return self._response(session)

    def reset(self, simulation_id: str) -> SimulationStateResponse:
        with self._lock:
            session = self._get_session(simulation_id)
            if session.tick > 0:
                historical_run = build_run_analytics(session)
                self._historical_runs.append(historical_run)
                self._historical_task_durations[historical_run.run_id] = deepcopy(session.task_completion_durations)
                del self._historical_runs[:-100]
                retained_ids = {run.run_id for run in self._historical_runs}
                self._historical_task_durations = {
                    run_id: durations
                    for run_id, durations in self._historical_task_durations.items()
                    if run_id in retained_ids
                }
            session.warehouse = session.initial_warehouse.model_copy(deep=True)
            session.tasks = deepcopy(session.initial_tasks)
            session.runtimes = self._runtimes_for(session.warehouse, session.tasks)
            session.status = SimulationStatus.PAUSED
            session.tick = 0
            session.distance_travelled = 0
            session.collision_holds = 0
            session.path_searches = 0
            session.completed_task_count = 0
            session.reserved_cells = []
            session.run_id = str(uuid4())
            session.started_at = datetime.now(timezone.utc)
            session.task_assigned_ticks = {}
            session.task_durations_by_robot = {robot.id: [] for robot in session.warehouse.robots}
            session.task_completion_durations = {}
            session.timeline = []
            session.event_records = []
            session.event_log = []
            session.runtimes = self._runtimes_for(session.warehouse, session.tasks)
            session.completed_task_count = sum(task.status == TaskStatus.COMPLETED for task in session.tasks)
            self._record(session, ["Simulation reset to its starting snapshot."])
            session.timeline.append({
                "tick": 0, "elapsed_seconds": 0.0, "completed_tasks": 0,
                "distance_travelled": 0, "waiting_seconds": 0.0,
            })
            self._sync_task_store(session.tasks)
            return self._response(session)

    def step(self, simulation_id: str) -> SimulationStateResponse:
        with self._lock:
            session = self._get_session(simulation_id)
            if session.status == SimulationStatus.COMPLETED:
                return self._response(session)
            was_running = session.status == SimulationStatus.RUNNING
            session.tick += 1
            events: list[str] = []

            newly_available = self._advance_robot_actions(session, events)
            self._dispatch_pending_tasks(session, events, newly_available)
            moved, holds = self._move_robots(session, events)
            session.distance_travelled += moved
            session.collision_holds += holds
            self._check_arrivals(session, events)

            tasks_done = bool(session.tasks) and all(
                task.status in (TaskStatus.COMPLETED, TaskStatus.FAILED) for task in session.tasks
            )
            active = any(robot.current_task_id for robot in session.warehouse.robots)
            pending = any(task.status == TaskStatus.PENDING for task in session.tasks)
            if tasks_done or (not session.tasks and not active):
                session.status = SimulationStatus.COMPLETED
                if tasks_done and events:
                    events.append("All queued tasks are complete.")
            elif pending and not active:
                if newly_available:
                    session.status = SimulationStatus.RUNNING if was_running else SimulationStatus.PAUSED
                else:
                    session.status = SimulationStatus.STALLED
                    events.append("Simulation stalled: no available robot can reach the remaining tasks.")
            elif active and moved == 0:
                active_runtimes = [
                    session.runtimes[robot.id]
                    for robot in session.warehouse.robots
                    if robot.current_task_id
                ]
                if active_runtimes and all(
                    runtime.phase in (RobotExecutionPhase.WAITING, RobotExecutionPhase.BLOCKED)
                    and runtime.waiting_ticks >= 4
                    for runtime in active_runtimes
                ):
                    session.status = SimulationStatus.STALLED
                    events.append("Simulation stalled: active robots remain blocked after route retries.")
                else:
                    session.status = SimulationStatus.RUNNING if was_running else SimulationStatus.PAUSED
            else:
                session.status = SimulationStatus.RUNNING if was_running else SimulationStatus.PAUSED
            for robot in session.warehouse.robots:
                runtime = session.runtimes[robot.id]
                if robot.status == RobotStatus.BUSY:
                    runtime.busy_ticks += 1
                if runtime.phase in (RobotExecutionPhase.WAITING, RobotExecutionPhase.BLOCKED):
                    runtime.total_wait_ticks += 1
            self._record(session, events or ["No robot movement was needed this step."])
            session.timeline.append({
                "tick": session.tick,
                "elapsed_seconds": session.tick * session.speed_ms / 1000,
                "completed_tasks": session.completed_task_count,
                "distance_travelled": session.distance_travelled,
                "waiting_seconds": sum(item.total_wait_ticks for item in session.runtimes.values()) * session.speed_ms / 1000,
            })
            self._sync_task_store(session.tasks)
            return self._response(session)

    def _get_session(self, simulation_id: str | None) -> SimulationSession:
        selected_id = simulation_id or self._last_session_id
        if not selected_id or selected_id not in self._sessions:
            raise SimulationNotFoundError("Simulation session was not found. Start a simulation first.")
        return self._sessions[selected_id]

    @staticmethod
    def _normalize_initial_state(
        warehouse: WarehouseGridState,
        tasks: list[SimulationTask],
    ) -> tuple[WarehouseGridState, list[SimulationTask], dict[str, RobotRuntime]]:
        cells = [[CellType.EMPTY if cell == CellType.ROBOT else cell for cell in row] for row in warehouse.cells]
        task_by_id = {task.id: task for task in tasks}
        used_robots: set[str] = set()
        robot_updates = {}
        task_updates = {}
        runtimes: dict[str, RobotRuntime] = {}

        for task in tasks:
            if task.status not in (TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS):
                continue
            candidate_ids = [
                robot.id
                for robot in warehouse.robots
                if robot.id not in used_robots
                and robot.status != RobotStatus.OFFLINE
                and (robot.current_task_id == task.id or robot.id == task.assigned_robot_id)
            ]
            if not candidate_ids:
                task_updates[task.id] = task.model_copy(
                    update={"status": TaskStatus.PENDING, "assigned_robot_id": None}
                )
                continue
            robot_id = candidate_ids[0]
            used_robots.add(robot_id)
            task_updates[task.id] = task.model_copy(update={"assigned_robot_id": robot_id})
            phase = (
                RobotExecutionPhase.MOVING_TO_DROPOFF
                if task.status == TaskStatus.IN_PROGRESS
                else RobotExecutionPhase.MOVING_TO_PICKUP
            )
            runtimes[robot_id] = RobotRuntime(
                phase=phase,
                carrying_task_id=task.id if task.status == TaskStatus.IN_PROGRESS else None,
            )
            robot_updates[robot_id] = {"status": RobotStatus.BUSY, "current_task_id": task.id}

        normalized_tasks = [task_updates.get(task.id, task) for task in tasks]
        normalized_robots = []
        for robot in warehouse.robots:
            update = robot_updates.get(robot.id)
            if update is None and (
                robot.status == RobotStatus.BUSY or robot.current_task_id is not None
            ):
                update = {
                    "status": RobotStatus.AVAILABLE
                    if robot.status == RobotStatus.BUSY
                    else robot.status,
                    "current_task_id": None,
                }
            normalized_robots.append(robot.model_copy(update=update or {}))
            runtimes.setdefault(
                robot.id,
                RobotRuntime(
                    phase=RobotExecutionPhase.OFFLINE
                    if robot.status == RobotStatus.OFFLINE
                    else RobotExecutionPhase.AVAILABLE
                ),
            )
        normalized_warehouse = warehouse.model_copy(
            update={"cells": cells, "robots": normalized_robots}, deep=True
        )
        return normalized_warehouse, normalized_tasks, runtimes

    @staticmethod
    def _runtimes_for(
        warehouse: WarehouseGridState, tasks: list[SimulationTask]
    ) -> dict[str, RobotRuntime]:
        runtimes: dict[str, RobotRuntime] = {}
        by_id = {task.id: task for task in tasks}
        for robot in warehouse.robots:
            task = by_id.get(robot.current_task_id or "")
            if task and task.status == TaskStatus.ASSIGNED:
                phase = RobotExecutionPhase.MOVING_TO_PICKUP
            elif task and task.status == TaskStatus.IN_PROGRESS:
                phase = RobotExecutionPhase.MOVING_TO_DROPOFF
            else:
                phase = (
                    RobotExecutionPhase.OFFLINE
                    if robot.status == RobotStatus.OFFLINE
                    else RobotExecutionPhase.AVAILABLE
                )
            runtimes[robot.id] = RobotRuntime(
                phase=phase,
                carrying_task_id=task.id if task and task.status == TaskStatus.IN_PROGRESS else None,
            )
        return runtimes

    @staticmethod
    def _record(session: SimulationSession, events: list[str]) -> None:
        session.events = events
        session.event_log = (session.event_log + events)[-100:]
        robot_ids = [robot.id for robot in session.warehouse.robots]
        task_ids = [task.id for task in session.tasks]
        for message in events:
            lower = message.lower()
            if "blocked:" in lower:
                kind = "blocked"
            elif "waiting:" in lower:
                kind = "waiting"
            elif "recalculated" in lower or "route was recalculated" in lower:
                kind = "path_recalculation"
            elif " assigned " in lower:
                kind = "assignment"
            elif "picked up" in lower:
                kind = "pickup"
            elif "reached drop-off" in lower:
                kind = "delivery"
            elif "completed delivery" in lower or "all queued tasks" in lower:
                kind = "completion"
            elif " moved to cell " in lower or "cleared its cell" in lower:
                kind = "movement"
            elif lower.startswith("simulation"):
                kind = "simulation"
            else:
                kind = "other"
            session.event_records.append({
                "tick": session.tick,
                "kind": kind,
                "robot_id": next((robot_id for robot_id in robot_ids if message.startswith(robot_id)), None),
                "task_id": next((task_id for task_id in task_ids if task_id in message), None),
                "message": message,
            })
        session.event_records = session.event_records[-1000:]

    @staticmethod
    def _response(session: SimulationSession) -> SimulationStateResponse:
        robots = [
            RobotExecutionState(
                robot_id=robot.id,
                state=session.runtimes[robot.id].phase,
                carrying_task_id=session.runtimes[robot.id].carrying_task_id,
                resume_state=session.runtimes[robot.id].resume_phase,
                waiting_ticks=session.runtimes[robot.id].waiting_ticks,
                planned_path=[GridCoordinate(row=row, col=col) for row, col in session.runtimes[robot.id].planned_path],
                delivered_count=session.runtimes[robot.id].delivered_count,
                distance_travelled=session.runtimes[robot.id].distance_travelled,
            )
            for robot in session.warehouse.robots
        ]
        return SimulationStateResponse(
            simulation_id=session.simulation_id,
            status=session.status,
            tick=session.tick,
            warehouse=session.warehouse.model_copy(deep=True),
            tasks=deepcopy(session.tasks),
            robots=robots,
            reserved_cells=[GridCoordinate(row=row, col=col) for row, col in session.reserved_cells],
            events=list(session.events),
            event_log=list(session.event_log),
            distance_travelled=session.distance_travelled,
            collision_holds=session.collision_holds,
            path_searches=session.path_searches,
            completed_task_count=session.completed_task_count,
            pathfinding_algorithm=session.pathfinding_algorithm,
            allocation_algorithm=session.allocation_algorithm,
            speed_ms=session.speed_ms,
            scenario_id=session.scenario_id,
            run_id=session.run_id,
            # Keep step responses compact; Analytics serves the full history
            # when the user opens that page.
            analytics=build_run_analytics(session, include_history=False),
        )

    @staticmethod
    def _task_map(session: SimulationSession) -> dict[str, SimulationTask]:
        return {task.id: task for task in session.tasks}

    def _set_robot(self, session: SimulationSession, robot_id: str, **changes) -> None:
        session.warehouse.robots = [
            robot.model_copy(update=changes) if robot.id == robot_id else robot
            for robot in session.warehouse.robots
        ]

    def _set_task(self, session: SimulationSession, task_id: str, **changes) -> None:
        session.tasks = [
            task.model_copy(update=changes) if task.id == task_id else task
            for task in session.tasks
        ]

    def _advance_robot_actions(self, session: SimulationSession, events: list[str]) -> set[str]:
        task_map = self._task_map(session)
        newly_available: set[str] = set()
        for robot in list(session.warehouse.robots):
            runtime = session.runtimes[robot.id]
            task = task_map.get(robot.current_task_id or "")
            if task is None:
                continue
            if runtime.phase == RobotExecutionPhase.PICKING_UP:
                self._set_task(session, task.id, status=TaskStatus.IN_PROGRESS)
                runtime.carrying_task_id = task.id
                runtime.phase = RobotExecutionPhase.MOVING_TO_DROPOFF
                runtime.planned_path = []
                events.append(f"{robot.id} picked up item for {task.id}.")
            elif runtime.phase == RobotExecutionPhase.DELIVERING:
                self._set_task(session, task.id, status=TaskStatus.COMPLETED)
                self._set_robot(
                    session,
                    robot.id,
                    status=RobotStatus.AVAILABLE,
                    current_task_id=None,
                )
                runtime.phase = RobotExecutionPhase.AVAILABLE
                runtime.carrying_task_id = None
                runtime.resume_phase = None
                runtime.planned_path = []
                runtime.waiting_ticks = 0
                runtime.delivered_count += 1
                session.completed_task_count += 1
                assigned_tick = session.task_assigned_ticks.pop(task.id, None)
                if assigned_tick is not None:
                    duration_seconds = max(1, session.tick - assigned_tick + 1) * session.speed_ms / 1000
                    session.task_durations_by_robot.setdefault(robot.id, []).append(duration_seconds)
                    session.task_completion_durations[task.id] = (robot.id, duration_seconds)
                newly_available.add(robot.id)
                events.append(f"{robot.id} completed delivery of {task.id}.")
        return newly_available

    def _dispatch_pending_tasks(
        self,
        session: SimulationSession,
        events: list[str],
        excluded_robot_ids: set[str] | None = None,
    ) -> None:
        excluded_robot_ids = excluded_robot_ids or set()
        if not any(task.status == TaskStatus.PENDING for task in session.tasks):
            return
        if not any(
            robot.status == RobotStatus.AVAILABLE and robot.current_task_id is None
            and robot.id not in excluded_robot_ids
            for robot in session.warehouse.robots
        ):
            return
        parameters = session.optimizer_parameters.model_copy(
            update={
                "seed": (
                    session.optimizer_parameters.seed
                    if session.optimizer_parameters.seed is not None
                    else 41 + session.tick
                )
            }
        )
        allocation_warehouse = session.warehouse.model_copy(deep=True)
        if excluded_robot_ids:
            allocation_warehouse.robots = [
                robot.model_copy(update={"status": RobotStatus.BUSY})
                if robot.id in excluded_robot_ids
                else robot
                for robot in allocation_warehouse.robots
            ]
        optimization_request = OptimizationRequest(
            warehouse=allocation_warehouse,
            tasks=[
                OptimizationTask.model_validate(task.model_dump(exclude={"created_at"}))
                for task in session.tasks
            ],
            parameters=parameters,
        )
        if session.allocation_algorithm == "NEAREST":
            problem = prepare_problem(optimization_request)
            pairs = []
            for robot_index in range(problem.robot_count):
                for task_index in range(problem.task_count):
                    distance = problem.route_costs[robot_index, task_index]
                    if distance < float("inf"):
                        task = problem.pending_tasks[task_index]
                        pairs.append((
                            -PRIORITY_RANK[task.priority],
                            float(distance),
                            problem.available_robots[robot_index].id,
                            task.id,
                        ))
            pairs.sort()
            assigned_robots: set[str] = set()
            assigned_tasks: set[str] = set()
            assignments = []
            for _priority, _distance, robot_id, task_id in pairs:
                if robot_id in assigned_robots or task_id in assigned_tasks:
                    continue
                assignments.append((robot_id, task_id))
                assigned_robots.add(robot_id)
                assigned_tasks.add(task_id)
        else:
            from app.algorithms.genetic import optimize as optimize_ga
            from app.algorithms.pso import optimize as optimize_pso

            problem = prepare_problem(optimization_request)
            outcome = (
                optimize_ga(problem, parameters)
                if session.allocation_algorithm == "GA"
                else optimize_pso(problem, parameters)
            )
            assignment_map = {
                (problem.available_robots[robot_index].id, problem.pending_tasks[task_index].id)
                for robot_index, task_index in evaluate_assignment(outcome.chromosome, problem).assignments
            }
            assignments = sorted(assignment_map)

        task_map = self._task_map(session)
        for robot_id, task_id in assignments:
            robot = next((item for item in session.warehouse.robots if item.id == robot_id), None)
            task = task_map.get(task_id)
            if (
                robot is None
                or task is None
                or robot.status != RobotStatus.AVAILABLE
                or robot.current_task_id is not None
                or task.status != TaskStatus.PENDING
            ):
                continue
            self._set_robot(
                session,
                robot_id,
                status=RobotStatus.BUSY,
                current_task_id=task_id,
            )
            self._set_task(
                session,
                task_id,
                status=TaskStatus.ASSIGNED,
                assigned_robot_id=robot_id,
            )
            old_runtime = session.runtimes[robot_id]
            session.runtimes[robot_id] = RobotRuntime(
                phase=RobotExecutionPhase.ASSIGNED,
                delivered_count=old_runtime.delivered_count,
                distance_travelled=old_runtime.distance_travelled,
                total_wait_ticks=old_runtime.total_wait_ticks,
                busy_ticks=old_runtime.busy_ticks,
                blocked_attempts=old_runtime.blocked_attempts,
            )
            session.task_assigned_ticks[task_id] = session.tick
            events.append(f"{robot_id} assigned {task_id} by {session.allocation_algorithm}.")

    @staticmethod
    def _effective_phase(runtime: RobotRuntime) -> RobotExecutionPhase:
        if runtime.phase in (RobotExecutionPhase.WAITING, RobotExecutionPhase.BLOCKED):
            return runtime.resume_phase or RobotExecutionPhase.MOVING_TO_PICKUP
        if runtime.phase == RobotExecutionPhase.ASSIGNED:
            return RobotExecutionPhase.MOVING_TO_PICKUP
        return runtime.phase

    def _destination(
        self,
        session: SimulationSession,
        robot_id: str,
        task: SimulationTask,
        phase: RobotExecutionPhase,
    ) -> Coordinate | None:
        station_id = (
            task.pickup_location
            if phase == RobotExecutionPhase.MOVING_TO_PICKUP
            else task.dropoff_location
        )
        stations = (
            session.warehouse.pickup_points
            if phase == RobotExecutionPhase.MOVING_TO_PICKUP
            else session.warehouse.dropoff_points
        )
        station = next((item for item in stations if item.id == station_id), None)
        return (station.row, station.col) if station else None

    @staticmethod
    def _search_grid(warehouse: WarehouseGridState) -> SearchGrid:
        blocked = frozenset(
            (row_index, col_index)
            for row_index, row in enumerate(warehouse.cells)
            for col_index, cell in enumerate(row)
            if cell in (CellType.SHELF, CellType.OBSTACLE)
        )
        return SearchGrid(rows=warehouse.rows, cols=warehouse.cols, blocked_cells=blocked)

    def _find_path(
        self, session: SimulationSession, start: Coordinate, goal: Coordinate
    ) -> list[Coordinate]:
        result = SEARCHERS[session.pathfinding_algorithm](self._search_grid(session.warehouse), start, goal)
        session.path_searches += 1
        return list(result.path) if result.success else []

    def _move_robots(self, session: SimulationSession, events: list[str]) -> tuple[int, int]:
        robots_by_id = {robot.id: robot for robot in session.warehouse.robots}
        task_map = self._task_map(session)
        positions = {robot.id: (robot.row, robot.col) for robot in session.warehouse.robots}
        occupied = {position for position in positions.values()}
        proposals: dict[str, Coordinate] = {}
        proposed_paths: dict[str, list[Coordinate]] = {}

        for robot_id in sorted(robots_by_id):
            robot = robots_by_id[robot_id]
            runtime = session.runtimes[robot_id]
            task = task_map.get(robot.current_task_id or "")
            if task is None or runtime.phase == RobotExecutionPhase.OFFLINE:
                runtime.planned_path = []
                continue
            phase = self._effective_phase(runtime)
            if phase not in MOVE_PHASES:
                continue
            goal = self._destination(session, robot_id, task, phase)
            if goal is None:
                runtime.phase = RobotExecutionPhase.BLOCKED
                runtime.resume_phase = phase
                runtime.waiting_ticks += 1
                runtime.blocked_attempts += 1
                events.append(f"{robot_id} is blocked: task station is missing.")
                continue
            start = positions[robot_id]
            if start == goal:
                continue
            path = self._find_path(session, start, goal)
            runtime.planned_path = path
            if len(path) < 2:
                runtime.phase = RobotExecutionPhase.BLOCKED
                runtime.resume_phase = phase
                runtime.waiting_ticks += 1
                runtime.blocked_attempts += 1
                events.append(f"{robot_id} is blocked: no path to its target.")
                continue

            # A repeatedly blocked robot may take a one-cell A*-validated detour
            # into a free staging cell to break a corridor deadlock.
            if runtime.waiting_ticks >= 2 and path[1] in occupied:
                staging_options = []
                for neighbor in self._search_grid(session.warehouse).neighbors(start):
                    if neighbor in occupied or neighbor == path[1]:
                        continue
                    continuation = self._find_path(session, neighbor, goal)
                    if continuation:
                        staging_options.append((len(continuation), neighbor, [start, *continuation]))
                if staging_options:
                    staging_options.sort(key=lambda item: (item[0], item[1][0], item[1][1]))
                    _length, _staging, path = staging_options[0]
                    runtime.planned_path = path
                    events.append(f"{robot_id} recalculated a yielding route.")
            proposals[robot_id] = path[1]
            proposed_paths[robot_id] = path

            # An idle robot occupying another robot's next cell yields one
            # walkable step, allowing the active robot to use the cell safely.
            blocker_id = next(
                (other_id for other_id, point in positions.items() if point == path[1]),
                None,
            )
            if blocker_id is not None:
                blocker = robots_by_id[blocker_id]
                if (
                    blocker.current_task_id is None
                    and blocker.status == RobotStatus.AVAILABLE
                    and blocker_id not in proposals
                ):
                    staging = [
                        point
                        for point in self._search_grid(session.warehouse).neighbors(positions[blocker_id])
                        if point not in occupied and point != path[1]
                    ]
                    if staging:
                        staging.sort(key=lambda point: (point[0], point[1]))
                        yielding_path = self._find_path(session, positions[blocker_id], staging[0])
                        if len(yielding_path) > 1:
                            proposals[blocker_id] = yielding_path[1]
                            proposed_paths[blocker_id] = yielding_path
                            session.runtimes[blocker_id].planned_path = yielding_path
                            events.append(f"{blocker_id} cleared its cell for {robot_id}.")

        # Rotate stable ID order by tick so repeated conflicts are fair and deterministic.
        priority_order = sorted(robots_by_id)
        if priority_order:
            offset = (session.tick - 1) % len(priority_order)
            priority_order = priority_order[offset:] + priority_order[:offset]
        rank = {robot_id: index for index, robot_id in enumerate(priority_order)}
        by_destination: dict[Coordinate, list[str]] = {}
        for robot_id, destination in proposals.items():
            by_destination.setdefault(destination, []).append(robot_id)
        winners: dict[str, Coordinate] = {}
        denied: set[str] = set()
        for destination, contenders in by_destination.items():
            contenders.sort(key=lambda robot_id: rank[robot_id])
            winners[contenders[0]] = destination
            denied.update(contenders[1:])

        occupant_by_cell = {position: robot_id for robot_id, position in positions.items()}
        accepted: set[str] = set()
        rejected: set[str] = set(denied)
        visiting: list[str] = []

        def can_move(robot_id: str) -> bool:
            if robot_id in accepted:
                return True
            if robot_id in rejected:
                return False
            if robot_id in visiting:
                cycle_start = visiting.index(robot_id)
                rejected.update(visiting[cycle_start:])
                return False
            destination = winners.get(robot_id)
            if destination is None:
                rejected.add(robot_id)
                return False
            occupant = occupant_by_cell.get(destination)
            if occupant is None:
                accepted.add(robot_id)
                return True
            if occupant == robot_id or occupant not in winners:
                rejected.add(robot_id)
                return False
            visiting.append(robot_id)
            possible = can_move(occupant)
            visiting.pop()
            if possible:
                accepted.add(robot_id)
                return True
            rejected.add(robot_id)
            return False

        for robot_id in priority_order:
            if robot_id in winners:
                can_move(robot_id)

        move_updates: dict[str, Coordinate] = {}
        for robot_id, destination in winners.items():
            runtime = session.runtimes[robot_id]
            previous_phase = self._effective_phase(runtime)
            if robot_id in accepted:
                if runtime.phase in (RobotExecutionPhase.WAITING, RobotExecutionPhase.BLOCKED):
                    events.append(f"{robot_id} resumed after its route was recalculated.")
                runtime.phase = previous_phase
                runtime.resume_phase = None
                runtime.waiting_ticks = 0
                move_updates[robot_id] = destination
                events.append(f"{robot_id} moved to cell ({destination[0]}, {destination[1]}).")
                runtime.distance_travelled += 1
            else:
                runtime.waiting_ticks += 1
                runtime.blocked_attempts += 1
                runtime.resume_phase = previous_phase
                runtime.phase = RobotExecutionPhase.WAITING
                runtime.planned_path = proposed_paths.get(robot_id, runtime.planned_path)
                events.append(f"{robot_id} waiting: its next cell is occupied or reserved.")

        for robot_id in denied:
            runtime = session.runtimes[robot_id]
            previous_phase = self._effective_phase(runtime)
            runtime.waiting_ticks += 1
            runtime.blocked_attempts += 1
            runtime.resume_phase = previous_phase
            runtime.phase = RobotExecutionPhase.WAITING
            runtime.planned_path = proposed_paths.get(robot_id, runtime.planned_path)
            events.append(f"{robot_id} waiting: another robot reserved the same cell.")

        session.warehouse.robots = [
            robot.model_copy(
                update={"row": move_updates[robot.id][0], "col": move_updates[robot.id][1]}
            )
            if robot.id in move_updates
            else robot
            for robot in session.warehouse.robots
        ]
        session.reserved_cells = [winners[robot_id] for robot_id in priority_order if robot_id in accepted]
        return len(move_updates), len(denied) + len(winners) - len(accepted)

    def _check_arrivals(self, session: SimulationSession, events: list[str]) -> None:
        task_map = self._task_map(session)
        for robot in session.warehouse.robots:
            runtime = session.runtimes[robot.id]
            task = task_map.get(robot.current_task_id or "")
            if task is None:
                continue
            phase = self._effective_phase(runtime)
            if phase not in MOVE_PHASES:
                continue
            destination = self._destination(session, robot.id, task, phase)
            if destination != (robot.row, robot.col):
                continue
            runtime.planned_path = []
            runtime.waiting_ticks = 0
            runtime.resume_phase = None
            if phase == RobotExecutionPhase.MOVING_TO_PICKUP:
                runtime.phase = RobotExecutionPhase.PICKING_UP
                events.append(f"{robot.id} reached pickup {task.pickup_location} for {task.id}.")
            else:
                runtime.phase = RobotExecutionPhase.DELIVERING
                events.append(f"{robot.id} reached drop-off {task.dropoff_location} for {task.id}.")


coordinator = SimulationCoordinator()
