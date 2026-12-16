"""CSV serialization for recorded simulation and algorithm analytics."""

from __future__ import annotations

import csv
from io import StringIO

from app.models.analytics import AnalyticsResponse


def analytics_to_csv(data: AnalyticsResponse) -> str:
    output = StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["section", "scenario_id", "run_id", "entity", "metric", "value", "unit", "recorded_at"])

    def write_run(run, section: str) -> None:
        at = run.started_at.isoformat()
        values = {
            "status": run.status,
            "pathfinding_algorithm": run.pathfinding_algorithm,
            "allocation_algorithm": run.allocation_algorithm,
            "ticks": run.tick,
            "simulation_time": (run.simulation_time_seconds, "seconds"),
            "robots": run.robot_count,
            "available_robots": run.available_robots,
            "busy_robots": run.busy_robots,
            "completed_tasks": run.completed_tasks,
            "pending_tasks": run.pending_tasks,
            "active_tasks": run.active_tasks,
            "failed_tasks": run.failed_tasks,
            "distance_travelled": (run.distance_travelled, "grid cells"),
            "average_task_completion": (run.average_task_completion_seconds, "seconds"),
            "fleet_utilization": (run.fleet_utilization, "ratio"),
            "completion_rate": (run.completion_rate, "ratio"),
            "prevented_collisions": run.prevented_collisions,
            "waiting_time": (run.waiting_seconds, "robot seconds"),
            "average_efficiency": (run.average_efficiency, "deliveries per 100 busy ticks"),
        }
        for metric, raw in values.items():
            value, unit = raw if isinstance(raw, tuple) else (raw, "")
            writer.writerow([section, run.scenario_id, run.run_id, "fleet", metric, value if value is not None else "", unit, at])
        for robot in run.robots:
            for metric, value, unit in (
                ("rank", robot.rank, "rank"),
                ("status", robot.status, ""),
                ("completed_tasks", robot.completed_tasks, "tasks"),
                ("distance_travelled", robot.distance_travelled, "grid cells"),
                ("average_task_time", robot.average_task_seconds, "seconds"),
                ("waiting_time", robot.waiting_seconds, "seconds"),
                ("blocked_attempts", robot.blocked_attempts, "attempts"),
                ("utilization", robot.utilization, "ratio"),
            ):
                writer.writerow([section, run.scenario_id, run.run_id, robot.robot_id, metric, value if value is not None else "", unit, at])
        for point in run.timeline:
            for metric, value, unit in (
                ("completed_tasks", point.completed_tasks, "tasks"),
                ("distance_travelled", point.distance_travelled, "grid cells"),
                ("waiting_time", point.waiting_seconds, "robot seconds"),
            ):
                writer.writerow(["timeline", run.scenario_id, run.run_id, f"tick-{point.tick}", metric, value, unit, at])
        for event in run.events:
            writer.writerow([
                "event", run.scenario_id, run.run_id, event.robot_id or "fleet",
                event.kind, event.message, f"tick={event.tick};task={event.task_id or ''}", at,
            ])

    for run in data.current_runs:
        write_run(run, "current_run")
    for run in data.historical_runs:
        write_run(run, "historical_run")
    for record in data.pathfinding_comparisons:
        at = record.recorded_at.isoformat()
        for result in record.results:
            for metric, value, unit in (
                ("success", result.success, ""),
                ("path_length", result.path_length, "grid moves"),
                ("visited_nodes", result.visited_count, "nodes"),
                ("expanded_nodes", result.expanded_count, "nodes"),
                ("execution_time", result.execution_time_ms, "milliseconds"),
            ):
                writer.writerow(["pathfinding_comparison", record.scenario_id, "", result.algorithm.value, metric, value, unit, at])
    for record in data.allocation_comparisons:
        at = record.recorded_at.isoformat()
        for label, result in (("ga", record.comparison.ga), ("pso", record.comparison.pso)):
            for metric, value, unit in (
                ("fitness", result.best_fitness, "objective score"),
                ("estimated_distance", result.total_estimated_distance, "grid cells"),
                ("successful_assignments", result.successful_assignments, "tasks"),
                ("execution_time", result.execution_time_ms, "milliseconds"),
                ("fitness_history", ";".join(str(value) for value in result.fitness_history), "samples"),
            ):
                writer.writerow(["allocation_comparison", record.scenario_id, "", label, metric, value, unit, at])
    return output.getvalue()
