"""Measured KPI, fair comparison, archive, and CSV analytics coverage."""

from __future__ import annotations

import unittest

from app.analytics_export import analytics_to_csv
from app.analytics_store import clear_comparison_records, comparison_records
from app.api.routes.analytics import compare_pathfinders, export_analytics_csv, get_analytics
from app.api.routes.optimization import compare_ga_and_pso
from app.models.analytics import AnalyticsResponse, PathfindingComparisonRequest
from app.models.optimization import OptimizationRequest
from app.models.pathfinding import GridCoordinate, PathfindingWarehouse
from app.models.simulation import SimulationStartRequest, SimulationStatus
from app.simulation.coordination import SimulationCoordinator
from main import app


def simulation_request(*, robot_specs=None, task_specs=None, speed_ms=100, scenario_id=None):
    rows, cols = 6, 8
    cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
    cells[2][1] = "PICKUP"
    cells[2][6] = "DROPOFF"
    pickups = [{"id": "P1", "type": "PICKUP", "row": 2, "col": 1}]
    dropoffs = [{"id": "D1", "type": "DROPOFF", "row": 2, "col": 6}]
    robots = robot_specs or [{"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}]
    tasks = task_specs if task_specs is not None else [{
        "id": "T1", "pickup_location": "P1", "dropoff_location": "D1",
        "priority": "High", "status": "Pending", "assigned_robot_id": None,
        "created_at": "2026-12-16T12:00:00Z",
    }]
    return SimulationStartRequest.model_validate({
        "warehouse": {
            "rows": rows, "cols": cols, "cells": cells,
            "pickup_points": pickups, "dropoff_points": dropoffs, "robots": robots,
        },
        "tasks": tasks,
        "pathfinding_algorithm": "astar",
        "allocation_algorithm": "NEAREST",
        "speed_ms": speed_ms,
        "scenario_id": scenario_id,
    })


def optimization_request(scenario_id="same-scenario"):
    rows, cols = 6, 8
    cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
    cells[2][1] = "PICKUP"
    cells[2][6] = "DROPOFF"
    return OptimizationRequest.model_validate({
        "warehouse": {
            "rows": rows, "cols": cols, "cells": cells,
            "pickup_points": [{"id": "P1", "type": "PICKUP", "row": 2, "col": 1}],
            "dropoff_points": [{"id": "D1", "type": "DROPOFF", "row": 2, "col": 6}],
            "robots": [{"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}],
        },
        "tasks": [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Pending", "assigned_robot_id": None}],
        "parameters": {"population_size": 4, "generations": 1, "iterations": 1, "seed": 13},
        "scenario_id": scenario_id,
    })


def run_to_completion(coordinator, simulation_id, limit=60):
    state = coordinator.get_state(simulation_id)
    for _ in range(limit):
        if state.status == SimulationStatus.COMPLETED:
            break
        state = coordinator.step(simulation_id)
    return state


class SimulationAnalyticsTests(unittest.TestCase):
    def setUp(self):
        self.coordinator = SimulationCoordinator()

    def test_completed_run_records_distance_time_utilization_and_completion(self):
        started = self.coordinator.start(simulation_request())
        final = run_to_completion(self.coordinator, started.simulation_id)
        analytics = self.coordinator.analytics().current_runs[0]
        self.assertEqual(analytics.completed_tasks, 1)
        self.assertEqual(analytics.pending_tasks, 0)
        self.assertEqual(analytics.completion_rate, 1.0)
        self.assertGreater(analytics.distance_travelled, 0)
        self.assertEqual(analytics.distance_travelled, analytics.robots[0].distance_travelled)
        self.assertGreater(analytics.average_task_completion_seconds, 0)
        self.assertGreater(analytics.simulation_time_seconds, 0)
        self.assertGreater(analytics.fleet_utilization, 0)
        self.assertEqual(analytics.robots[0].completed_tasks, 1)
        self.assertEqual(analytics.robots[0].rank, 1)
        self.assertEqual(analytics.timeline[-1].completed_tasks, 1)
        self.assertTrue(any(event.kind == "completion" for event in analytics.events))

    def test_empty_and_missing_duration_metrics_are_safe(self):
        empty = self.coordinator.start(simulation_request(task_specs=[]))
        self.assertEqual(empty.analytics.completion_rate, 0)
        self.assertEqual(empty.analytics.fleet_utilization, 0)
        self.assertIsNone(empty.analytics.average_task_completion_seconds)
        self.assertEqual(empty.analytics.average_efficiency, 0)

        preassigned = simulation_request(task_specs=[{
            "id": "T1", "pickup_location": "P1", "dropoff_location": "D1",
            "priority": "High", "status": "In Progress", "assigned_robot_id": "R1",
            "created_at": "",
        }], robot_specs=[{"id": "R1", "row": 1, "col": 1, "battery": 90, "status": "BUSY", "current_task_id": "T1"}])
        started = self.coordinator.start(preassigned)
        final = run_to_completion(self.coordinator, started.simulation_id)
        self.assertEqual(final.analytics.completed_tasks, 1)
        self.assertIsNone(final.analytics.average_task_completion_seconds)

    def test_multiple_deliveries_and_explicit_failures_use_real_task_counts(self):
        specs = [
            {"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Pending", "assigned_robot_id": None, "created_at": ""},
            {"id": "T2", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Medium", "status": "Pending", "assigned_robot_id": None, "created_at": ""},
            {"id": "T3", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Low", "status": "Failed", "assigned_robot_id": None, "created_at": ""},
        ]
        started = self.coordinator.start(simulation_request(task_specs=specs))
        final = run_to_completion(self.coordinator, started.simulation_id)
        self.assertEqual(final.analytics.completed_tasks, 2)
        self.assertEqual(final.analytics.failed_tasks, 1)
        self.assertEqual(final.analytics.task_total, 3)
        self.assertEqual(final.analytics.completion_rate, 2 / 3)
        self.assertEqual(final.analytics.robots[0].completed_tasks, 2)
        self.assertEqual(len(self.coordinator.analytics().current_runs[0].timeline), final.tick + 1)

    def test_waiting_event_and_blocked_attempts_are_recorded(self):
        cells_tasks = [
            {"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Assigned", "assigned_robot_id": "R1", "created_at": ""},
            {"id": "T2", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Assigned", "assigned_robot_id": "R2", "created_at": ""},
        ]
        request = simulation_request(
            robot_specs=[
                {"id": "R1", "row": 2, "col": 0, "battery": 90, "status": "BUSY", "current_task_id": "T1"},
                {"id": "R2", "row": 2, "col": 2, "battery": 90, "status": "BUSY", "current_task_id": "T2"},
            ], task_specs=cells_tasks,
        )
        snapshot = self.coordinator.start(request)
        state = self.coordinator.step(snapshot.simulation_id)
        analytics = self.coordinator.analytics().current_runs[0]
        self.assertGreater(analytics.waiting_seconds, 0)
        waiting_robot = next(robot for robot in analytics.robots if robot.robot_id == "R2")
        self.assertGreater(waiting_robot.blocked_attempts, 0)
        self.assertTrue(any(event.kind == "waiting" for event in analytics.events))

    def test_reset_archives_completed_run_and_starts_new_run_id(self):
        started = self.coordinator.start(simulation_request(scenario_id="fixed-scenario"))
        finished = run_to_completion(self.coordinator, started.simulation_id)
        next_run = self.coordinator.reset(started.simulation_id)
        self.assertNotEqual(next_run.run_id, finished.run_id)
        self.assertEqual(next_run.scenario_id, "fixed-scenario")
        self.assertEqual(next_run.tick, 0)
        second_finished = run_to_completion(self.coordinator, started.simulation_id)
        self.coordinator.reset(started.simulation_id)
        archived = self.coordinator.analytics()
        self.assertEqual(len(archived.historical_runs), 2)
        self.assertEqual([run.completed_tasks for run in archived.historical_runs], [1, 1])
        self.assertEqual({run.run_id for run in archived.historical_runs}, {finished.run_id, second_finished.run_id})


class ComparisonAndExportTests(unittest.TestCase):
    def setUp(self):
        clear_comparison_records()

    def test_pathfinding_comparison_uses_one_identical_input_for_three_searches(self):
        request = PathfindingComparisonRequest(
            scenario_id="warehouse-1",
            warehouse=PathfindingWarehouse(rows=5, cols=5, blocked_cells=[GridCoordinate(row=2, col=2)]),
            start=GridCoordinate(row=0, col=0),
            goal=GridCoordinate(row=4, col=4),
        )
        record = compare_pathfinders(request)
        self.assertEqual([result.algorithm.value for result in record.results], ["bfs", "dfs", "astar"])
        self.assertEqual(record.scenario_id, "warehouse-1")
        self.assertTrue(all(result.success for result in record.results))
        self.assertEqual(len({record.input_fingerprint}), 1)
        self.assertEqual(len(record.results), 3)
        self.assertEqual(comparison_records()[0][-1].input_fingerprint, record.input_fingerprint)

    def test_ga_pso_comparison_is_stored_with_same_scenario_and_input_fingerprint(self):
        first = compare_ga_and_pso(optimization_request())
        second = compare_ga_and_pso(optimization_request())
        self.assertEqual(first.scenario_id, "same-scenario")
        allocation = comparison_records()[1]
        self.assertEqual(len(allocation), 2)
        self.assertEqual(allocation[0].input_fingerprint, allocation[1].input_fingerprint)
        self.assertEqual(allocation[0].scenario_id, allocation[1].scenario_id)
        self.assertEqual(first.ga.pending_task_count, first.pso.pending_task_count)

    def test_csv_contains_run_robot_timeline_and_comparison_rows(self):
        coordinator = SimulationCoordinator()
        started = coordinator.start(simulation_request())
        run_to_completion(coordinator, started.simulation_id)
        compare_pathfinders(PathfindingComparisonRequest(
            scenario_id="export-scenario",
            warehouse=PathfindingWarehouse(rows=5, cols=5),
            start=GridCoordinate(row=0, col=0),
            goal=GridCoordinate(row=4, col=4),
        ))
        compare_ga_and_pso(optimization_request())
        csv_text = analytics_to_csv(coordinator.analytics())
        self.assertIn("scenario_id", csv_text.splitlines()[0])
        self.assertIn("current_run", csv_text)
        self.assertIn("R1", csv_text)
        self.assertIn("timeline", csv_text)
        self.assertIn("event", csv_text)
        self.assertIn("pathfinding_comparison", csv_text)
        self.assertIn("allocation_comparison", csv_text)
        self.assertIn("distance_travelled", csv_text)

    def test_analytics_and_csv_http_routes_are_registered(self):
        response = export_analytics_csv()
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/csv", response.media_type)
        self.assertIn("scenario_id", response.body.decode("utf-8").splitlines()[0])
        self.assertIsInstance(get_analytics(), AnalyticsResponse)
        paths = {route.path for route in app.routes}
        self.assertIn("/api/v1/analytics/export.csv", paths)
        self.assertIn("/api/v1/analytics", paths)


if __name__ == "__main__":
    unittest.main()
