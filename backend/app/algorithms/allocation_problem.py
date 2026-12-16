"""Shared A*-based costs and objective evaluation for allocation optimizers."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.algorithms.astar import search as astar_search
from app.algorithms.search_types import SearchGrid
from app.models.optimization import (
    OptimizationRequest,
    OptimizationTask,
    TaskPriority,
)
from app.models.warehouse import CellType, WarehouseRobotModel

PRIORITY_RANK: dict[TaskPriority, int] = {
    TaskPriority.LOW: 1,
    TaskPriority.MEDIUM: 2,
    TaskPriority.HIGH: 3,
    TaskPriority.CRITICAL: 4,
}

# Higher-priority tasks receive a lower per-cell route cost and a larger
# penalty when left unassigned. The missed-task penalty is chosen above the
# longest possible two-leg route on the supported grid so reachable work is
# assigned whenever an eligible robot is available.
PRIORITY_DISTANCE_FACTOR: dict[TaskPriority, float] = {
    TaskPriority.CRITICAL: 0.65,
    TaskPriority.HIGH: 0.82,
    TaskPriority.MEDIUM: 1.0,
    TaskPriority.LOW: 1.18,
}
WORKLOAD_BALANCE_WEIGHT = 0.5


@dataclass(slots=True)
class AllocationProblem:
    request: OptimizationRequest
    all_robots: list[WarehouseRobotModel]
    available_robots: list[WarehouseRobotModel]
    pending_tasks: list[OptimizationTask]
    distances: np.ndarray
    route_costs: np.ndarray
    reachable_tasks: np.ndarray
    unreachable_task_ids: list[str]
    preprocessing_time_ms: float
    unassigned_penalties: np.ndarray

    @property
    def robot_count(self) -> int:
        return len(self.available_robots)

    @property
    def task_count(self) -> int:
        return len(self.pending_tasks)


@dataclass(frozen=True, slots=True)
class FitnessMetrics:
    fitness: float
    completion_cost: float
    unassigned_penalty: float
    total_distance: int
    workload_balance_std_dev: float
    assignments: tuple[tuple[int, int], ...]


def prepare_problem(request: OptimizationRequest) -> AllocationProblem:
    from time import perf_counter

    started_at = perf_counter()
    all_robots = request.warehouse.robots
    available_robots = [
        robot
        for robot in all_robots
        if robot.status == "AVAILABLE" and robot.current_task_id is None
    ]
    pending_tasks = [task for task in request.tasks if task.status == "Pending"]
    robot_count = len(available_robots)
    task_count = len(pending_tasks)

    blocked = frozenset(
        (row_index, col_index)
        for row_index, row in enumerate(request.warehouse.cells)
        for col_index, cell in enumerate(row)
        if cell in (CellType.SHELF, CellType.OBSTACLE)
    )
    grid = SearchGrid(
        rows=request.warehouse.rows,
        cols=request.warehouse.cols,
        blocked_cells=blocked,
    )
    pickup_by_id = {station.id: station for station in request.warehouse.pickup_points}
    dropoff_by_id = {station.id: station for station in request.warehouse.dropoff_points}
    distances = np.full((robot_count, task_count), np.inf, dtype=np.float64)
    path_distance_cache: dict[tuple[tuple[int, int], tuple[int, int]], int | None] = {}

    def route_distance(start: tuple[int, int], goal: tuple[int, int]) -> int | None:
        key = (start, goal)
        if key not in path_distance_cache:
            result = astar_search(grid, start, goal)
            path_distance_cache[key] = result.path_length if result.success else None
        return path_distance_cache[key]

    for robot_index, robot in enumerate(available_robots):
        start = (robot.row, robot.col)
        for task_index, task in enumerate(pending_tasks):
            pickup = pickup_by_id[task.pickup_location]
            dropoff = dropoff_by_id[task.dropoff_location]
            to_pickup = route_distance(start, (pickup.row, pickup.col))
            to_dropoff = route_distance(
                (pickup.row, pickup.col), (dropoff.row, dropoff.col)
            )
            if to_pickup is not None and to_dropoff is not None:
                distances[robot_index, task_index] = to_pickup + to_dropoff

    priority_factors = np.array(
        [PRIORITY_DISTANCE_FACTOR[task.priority] for task in pending_tasks],
        dtype=np.float64,
    )
    route_costs = distances * priority_factors[np.newaxis, :] if task_count else distances.copy()
    reachable_tasks = (
        np.isfinite(distances).any(axis=0)
        if robot_count and task_count
        else np.zeros(task_count, dtype=bool)
    )
    unreachable_task_ids = [
        task.id
        for index, task in enumerate(pending_tasks)
        if robot_count and not reachable_tasks[index]
    ]
    # Big enough to prefer assigning any reachable task over leaving it open;
    # the priority increment makes Critical work more expensive to skip.
    penalty_base = float(10_000 + 4 * request.warehouse.rows * request.warehouse.cols)
    unassigned_penalties = np.array(
        [penalty_base + PRIORITY_RANK[task.priority] * 100 for task in pending_tasks],
        dtype=np.float64,
    )
    preprocessing_time_ms = (perf_counter() - started_at) * 1000
    return AllocationProblem(
        request=request,
        all_robots=all_robots,
        available_robots=available_robots,
        pending_tasks=pending_tasks,
        distances=distances,
        route_costs=route_costs,
        reachable_tasks=reachable_tasks,
        unreachable_task_ids=unreachable_task_ids,
        preprocessing_time_ms=preprocessing_time_ms,
        unassigned_penalties=unassigned_penalties,
    )


def repair_assignment(
    chromosome: np.ndarray,
    problem: AllocationProblem,
    rng: np.random.Generator | None = None,
    preference_matrix: np.ndarray | None = None,
) -> np.ndarray:
    """Return a valid one-task-per-robot matching, filling feasible open slots.

    An augmenting-path matching step preserves chromosome preferences where
    possible while repairing duplicate tasks and unreachable robot/task pairs.
    """
    robot_count, task_count = problem.robot_count, problem.task_count
    if robot_count == 0 or task_count == 0:
        return np.full(robot_count, -1, dtype=np.int32)

    preferences = preference_matrix
    if preferences is None:
        preferences = -problem.route_costs
    preferred_genes = np.full(robot_count, -1, dtype=np.int32)
    for robot_index in range(min(robot_count, chromosome.size)):
        task_index = int(chromosome[robot_index])
        if 0 <= task_index < task_count and np.isfinite(problem.distances[robot_index, task_index]):
            preferred_genes[robot_index] = task_index

    def task_order(robot_index: int) -> list[int]:
        feasible = np.flatnonzero(np.isfinite(problem.distances[robot_index])).tolist()
        preferred = int(preferred_genes[robot_index])
        if preferred in feasible:
            feasible.remove(preferred)
            feasible.insert(0, preferred)
        if preferences is not None:
            feasible.sort(
                key=lambda task_index: (
                    task_index != preferred,
                    -float(preferences[robot_index, task_index]),
                    float(problem.route_costs[robot_index, task_index]),
                )
            )
            if preferred in feasible:
                feasible.remove(preferred)
                feasible.insert(0, preferred)
        elif rng is not None:
            rng.shuffle(feasible)
        else:
            feasible.sort(
                key=lambda task_index: (
                    -float(problem.unassigned_penalties[task_index] - problem.route_costs[robot_index, task_index]),
                    float(problem.route_costs[robot_index, task_index]),
                )
            )
        return feasible

    matched_task_to_robot: dict[int, int] = {}
    robot_order = sorted(
        range(robot_count),
        key=lambda robot_index: (
            int(np.isfinite(problem.distances[robot_index]).sum()),
            robot_index,
        ),
    )

    def augment(robot_index: int, seen_tasks: set[int]) -> bool:
        for task_index in task_order(robot_index):
            if task_index in seen_tasks:
                continue
            seen_tasks.add(task_index)
            owner = matched_task_to_robot.get(task_index)
            if owner is None or augment(owner, seen_tasks):
                matched_task_to_robot[task_index] = robot_index
                return True
        return False

    for robot_index in robot_order:
        augment(robot_index, set())

    repaired = np.full(robot_count, -1, dtype=np.int32)
    for task_index, robot_index in matched_task_to_robot.items():
        repaired[robot_index] = task_index
    return repaired


def evaluate_assignment(chromosome: np.ndarray, problem: AllocationProblem) -> FitnessMetrics:
    seen_tasks: set[int] = set()
    assignments: list[tuple[int, int]] = []
    loads = np.zeros(problem.robot_count, dtype=np.float64)
    total_distance = 0
    route_cost = 0.0

    for robot_index, raw_task_index in enumerate(chromosome.tolist()):
        task_index = int(raw_task_index)
        if task_index < 0:
            continue
        if task_index >= problem.task_count or task_index in seen_tasks:
            return FitnessMetrics(
                fitness=float("inf"),
                completion_cost=float("inf"),
                unassigned_penalty=float("inf"),
                total_distance=0,
                workload_balance_std_dev=float("inf"),
                assignments=(),
            )
        distance = problem.distances[robot_index, task_index]
        if not np.isfinite(distance):
            return FitnessMetrics(
                fitness=float("inf"),
                completion_cost=float("inf"),
                unassigned_penalty=float("inf"),
                total_distance=0,
                workload_balance_std_dev=float("inf"),
                assignments=(),
            )
        seen_tasks.add(task_index)
        assignments.append((robot_index, task_index))
        loads[robot_index] = distance
        total_distance += int(distance)
        route_cost += float(problem.route_costs[robot_index, task_index])

    balance_std = float(np.std(loads)) if problem.robot_count else 0.0
    balance_cost = WORKLOAD_BALANCE_WEIGHT * balance_std
    completion_cost = route_cost + balance_cost
    missed_cost = 0.0
    if problem.robot_count:
        for task_index, is_reachable in enumerate(problem.reachable_tasks.tolist()):
            if is_reachable and task_index not in seen_tasks:
                missed_cost += float(problem.unassigned_penalties[task_index])
    # With no available robot there is no feasible decision to optimize; keep
    # the algorithm result finite and report the pending tasks as unassigned.
    fitness = completion_cost + missed_cost
    return FitnessMetrics(
        fitness=fitness,
        completion_cost=completion_cost,
        unassigned_penalty=missed_cost,
        total_distance=total_distance,
        workload_balance_std_dev=balance_std,
        assignments=tuple(assignments),
    )
