"""Derive analytics only from counters recorded by the simulation engine."""

from __future__ import annotations

from datetime import datetime, timezone
from hashlib import sha256
import json

from app.models.analytics import (
    AnalyticsEvent,
    AnalyticsTimelinePoint,
    RobotAnalytics,
    SimulationRunAnalytics,
)
from app.models.optimization import TaskStatus
from app.models.warehouse import RobotStatus


def scenario_id_for(warehouse, tasks) -> str:
    payload = {
        "warehouse": warehouse.model_dump(mode="json"),
        "tasks": [task.model_dump(mode="json", exclude={"created_at"}) for task in tasks],
    }
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return f"scenario-{sha256(encoded.encode('utf-8')).hexdigest()[:16]}"


def build_run_analytics(session, *, include_history: bool = True) -> SimulationRunAnalytics:
    task_total = len(session.tasks)
    completed = sum(task.status == TaskStatus.COMPLETED for task in session.tasks)
    failed = sum(task.status == TaskStatus.FAILED for task in session.tasks)
    pending = sum(task.status == TaskStatus.PENDING for task in session.tasks)
    active = sum(task.status in (TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS) for task in session.tasks)
    elapsed = session.tick * session.speed_ms / 1000
    busy_robot_ticks = sum(runtime.busy_ticks for runtime in session.runtimes.values())
    online_robots = sum(robot.status != RobotStatus.OFFLINE for robot in session.warehouse.robots)
    busy_robots = sum(robot.status == RobotStatus.BUSY for robot in session.warehouse.robots)
    available = sum(robot.status == RobotStatus.AVAILABLE for robot in session.warehouse.robots)
    wait_ticks = sum(runtime.total_wait_ticks for runtime in session.runtimes.values())
    measured_durations = [
        duration
        for durations in session.task_durations_by_robot.values()
        for duration in durations
    ]
    average_task_seconds = (
        sum(measured_durations) / len(measured_durations) if measured_durations else None
    )

    robot_data = []
    for robot in session.warehouse.robots:
        runtime = session.runtimes[robot.id]
        durations = session.task_durations_by_robot.get(robot.id, [])
        robot_data.append({
            "robot_id": robot.id,
            "completed_tasks": runtime.delivered_count,
            "distance_travelled": runtime.distance_travelled,
            "average_task_seconds": sum(durations) / len(durations) if durations else None,
            "waiting_seconds": runtime.total_wait_ticks * session.speed_ms / 1000,
            "blocked_attempts": runtime.blocked_attempts,
            "utilization": runtime.busy_ticks / session.tick if session.tick else 0.0,
            "status": runtime.phase.value,
        })
    # Transparent lexicographic ranking: more deliveries, then fewer blocked
    # attempts, less waiting, then shorter measured distance; ID breaks ties.
    ordered = sorted(
        robot_data,
        key=lambda item: (
            -item["completed_tasks"], item["blocked_attempts"],
            item["waiting_seconds"], item["distance_travelled"], item["robot_id"],
        ),
    )
    ranks = {item["robot_id"]: index + 1 for index, item in enumerate(ordered)}
    robots = [RobotAnalytics(**item, rank=ranks[item["robot_id"]]) for item in robot_data]

    timeline = [AnalyticsTimelinePoint(**item) for item in session.timeline] if include_history else []
    events = [AnalyticsEvent(**item) for item in session.event_records] if include_history else []
    return SimulationRunAnalytics(
        scenario_id=session.scenario_id,
        run_id=session.run_id,
        simulation_id=session.simulation_id,
        status=session.status.value,
        started_at=session.started_at,
        pathfinding_algorithm=session.pathfinding_algorithm.value,
        allocation_algorithm=session.allocation_algorithm,
        tick=session.tick,
        speed_ms=session.speed_ms,
        robot_count=len(session.warehouse.robots),
        available_robots=available,
        busy_robots=busy_robots,
        completed_tasks=completed,
        pending_tasks=pending,
        active_tasks=active,
        failed_tasks=failed,
        task_total=task_total,
        distance_travelled=session.distance_travelled,
        average_task_completion_seconds=average_task_seconds,
        simulation_time_seconds=elapsed,
        fleet_utilization=(busy_robot_ticks / (online_robots * session.tick)) if online_robots and session.tick else 0.0,
        completion_rate=(completed / task_total) if task_total else 0.0,
        prevented_collisions=session.collision_holds,
        waiting_seconds=wait_ticks * session.speed_ms / 1000,
        average_efficiency=(sum(runtime.delivered_count for runtime in session.runtimes.values()) * 100 / busy_robot_ticks) if busy_robot_ticks else 0.0,
        robots=robots,
        timeline=timeline,
        events=events,
    )
