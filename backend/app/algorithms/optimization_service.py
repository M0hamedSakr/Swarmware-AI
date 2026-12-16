"""Application services for independent task-allocation recommendations."""

from __future__ import annotations

from app.algorithms.allocation_problem import (
    AllocationProblem,
    PRIORITY_DISTANCE_FACTOR,
    WORKLOAD_BALANCE_WEIGHT,
    evaluate_assignment,
    prepare_problem,
)
from app.algorithms.genetic import optimize as optimize_ga
from app.algorithms.pso import optimize as optimize_pso
from app.models.optimization import (
    OptimizationAlgorithm,
    OptimizationComparison,
    OptimizationRequest,
    OptimizationResult,
    RobotWorkload,
    TaskPriority,
    TaskAssignment,
)


def _build_result(
    problem: AllocationProblem,
    algorithm: OptimizationAlgorithm,
    outcome,
) -> OptimizationResult:
    metrics = evaluate_assignment(outcome.chromosome, problem)
    assigned_task_indices = {task_index for _robot_index, task_index in metrics.assignments}
    assignments = [
        TaskAssignment(
            robot_id=problem.available_robots[robot_index].id,
            task_id=problem.pending_tasks[task_index].id,
            estimated_distance=int(problem.distances[robot_index, task_index]),
            completion_cost=float(problem.route_costs[robot_index, task_index]),
            priority=problem.pending_tasks[task_index].priority,
        )
        for robot_index, task_index in metrics.assignments
    ]
    assigned_by_robot = {robot_index: task_index for robot_index, task_index in metrics.assignments}
    workload_by_id = {
        problem.available_robots[robot_index].id: (
            1 if robot_index in assigned_by_robot else 0,
            int(problem.distances[robot_index, assigned_by_robot[robot_index]])
            if robot_index in assigned_by_robot
            else 0,
        )
        for robot_index in range(problem.robot_count)
    }
    workloads = [
        RobotWorkload(
            robot_id=robot.id,
            status=robot.status.value if hasattr(robot.status, "value") else str(robot.status),
            task_count=workload_by_id.get(robot.id, (0, 0))[0],
            estimated_distance=workload_by_id.get(robot.id, (0, 0))[1],
        )
        for robot in problem.all_robots
    ]
    unassigned_ids = [
        task.id
        for index, task in enumerate(problem.pending_tasks)
        if index not in assigned_task_indices
    ]
    return OptimizationResult(
        algorithm=algorithm,
        assignments=assignments,
        best_fitness=float(metrics.fitness),
        fitness_history=[float(value) for value in outcome.fitness_history],
        generations=outcome.steps if algorithm == OptimizationAlgorithm.GA else 0,
        iterations=outcome.steps if algorithm == OptimizationAlgorithm.PSO else 0,
        execution_time_ms=float(outcome.execution_time_ms),
        path_preprocessing_time_ms=float(problem.preprocessing_time_ms),
        total_estimated_distance=metrics.total_distance,
        total_completion_cost=float(metrics.completion_cost),
        successful_assignments=len(assignments),
        pending_task_count=len(problem.pending_tasks),
        unassigned_task_ids=unassigned_ids,
        unreachable_task_ids=list(problem.unreachable_task_ids),
        workload_distribution=workloads,
        workload_balance_std_dev=float(metrics.workload_balance_std_dev),
        cost_weights={
            "critical_priority_factor": PRIORITY_DISTANCE_FACTOR[TaskPriority.CRITICAL],
            "high_priority_factor": PRIORITY_DISTANCE_FACTOR[TaskPriority.HIGH],
            "medium_priority_factor": PRIORITY_DISTANCE_FACTOR[TaskPriority.MEDIUM],
            "low_priority_factor": PRIORITY_DISTANCE_FACTOR[TaskPriority.LOW],
            "workload_balance_weight": WORKLOAD_BALANCE_WEIGHT,
            "unassigned_penalty_base": float(
                10_000 + 4 * problem.request.warehouse.rows * problem.request.warehouse.cols
            ),
        },
    )


def run_ga(request: OptimizationRequest) -> OptimizationResult:
    problem = prepare_problem(request)
    return _build_result(problem, OptimizationAlgorithm.GA, optimize_ga(problem, request.parameters))


def run_pso(request: OptimizationRequest) -> OptimizationResult:
    problem = prepare_problem(request)
    return _build_result(problem, OptimizationAlgorithm.PSO, optimize_pso(problem, request.parameters))


def _quality_key(result: OptimizationResult) -> tuple[int, float, int, float]:
    return (
        -result.successful_assignments,
        result.best_fitness,
        result.total_estimated_distance,
        result.workload_balance_std_dev,
    )


def compare_optimizers(request: OptimizationRequest) -> OptimizationComparison:
    """Run GA and PSO with the same A* matrix, then explain the observed winner."""
    problem = prepare_problem(request)
    ga = _build_result(problem, OptimizationAlgorithm.GA, optimize_ga(problem, request.parameters))
    pso = _build_result(problem, OptimizationAlgorithm.PSO, optimize_pso(problem, request.parameters))

    ga_key, pso_key = _quality_key(ga), _quality_key(pso)
    if ga_key[0] != pso_key[0]:
        winner = "ga" if ga_key[0] < pso_key[0] else "pso"
        reason = "assigned more pending tasks"
    elif abs(ga.best_fitness - pso.best_fitness) > 1e-8:
        winner = "ga" if ga.best_fitness < pso.best_fitness else "pso"
        reason = "achieved the lower fitness"
    elif ga.total_estimated_distance != pso.total_estimated_distance:
        winner = "ga" if ga.total_estimated_distance < pso.total_estimated_distance else "pso"
        reason = "achieved the shorter total route distance"
    elif abs(ga.workload_balance_std_dev - pso.workload_balance_std_dev) > 1e-8:
        winner = "ga" if ga.workload_balance_std_dev < pso.workload_balance_std_dev else "pso"
        reason = "achieved the more balanced workload"
    else:
        winner = "tie"
        reason = "produced the same assignment quality"

    if winner == "tie":
        explanation = (
            f"GA and PSO both assigned {ga.successful_assignments} of {ga.pending_task_count} "
            f"pending tasks with fitness {ga.best_fitness:.2f} and total distance "
            f"{ga.total_estimated_distance}; neither had a quality advantage."
        )
    else:
        selected, other = (ga, pso) if winner == "ga" else (pso, ga)
        label = "GA" if winner == "ga" else "PSO"
        explanation = (
            f"{label} wins because it {reason}: it assigned {selected.successful_assignments} "
            f"of {selected.pending_task_count} pending tasks (fitness {selected.best_fitness:.2f}, "
            f"distance {selected.total_estimated_distance}), compared with "
            f"{other.successful_assignments} (fitness {other.best_fitness:.2f}, "
            f"distance {other.total_estimated_distance})."
        )
    return OptimizationComparison(ga=ga, pso=pso, winner=winner, explanation=explanation)
