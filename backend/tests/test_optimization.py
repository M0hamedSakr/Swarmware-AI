"""Coverage for A*-based GA and discrete PSO allocation recommendations."""

import copy
import unittest

from pydantic import ValidationError

from app.api.routes.optimization import (
    compare_ga_and_pso,
    optimize_with_ga,
    optimize_with_pso,
)
from app.models.optimization import OptimizationRequest
from main import app


def make_request(
    *,
    robot_specs=None,
    task_specs=None,
    blocked_cells=(),
    generations=3,
    iterations=3,
    population_size=6,
):
    rows, cols = 6, 8
    cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
    cells[2][1] = "PICKUP"
    cells[2][6] = "DROPOFF"
    cells[4][1] = "PICKUP"
    cells[4][6] = "DROPOFF"
    for row, col in blocked_cells:
        cells[row][col] = "OBSTACLE"
    robots = robot_specs if robot_specs is not None else [
        {"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None},
        {"id": "R2", "row": 5, "col": 0, "battery": 80, "status": "AVAILABLE", "current_task_id": None},
    ]
    tasks = task_specs if task_specs is not None else [
        {"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Pending", "assigned_robot_id": None},
        {"id": "T2", "pickup_location": "P2", "dropoff_location": "D2", "priority": "Low", "status": "Pending", "assigned_robot_id": None},
    ]
    return OptimizationRequest.model_validate({
        "warehouse": {
            "rows": rows,
            "cols": cols,
            "cells": cells,
            "pickup_points": [
                {"id": "P1", "type": "PICKUP", "row": 2, "col": 1},
                {"id": "P2", "type": "PICKUP", "row": 4, "col": 1},
            ],
            "dropoff_points": [
                {"id": "D1", "type": "DROPOFF", "row": 2, "col": 6},
                {"id": "D2", "type": "DROPOFF", "row": 4, "col": 6},
            ],
            "robots": robots,
        },
        "tasks": tasks,
        "parameters": {
            "population_size": population_size,
            "generations": generations,
            "iterations": iterations,
            "seed": 17,
        },
    })


class OptimizationValidationTests(unittest.TestCase):
    def test_invalid_task_station_reference_is_rejected(self):
        request_data = make_request().model_dump()
        request_data["tasks"][0]["pickup_location"] = "missing"
        with self.assertRaises(ValidationError):
            OptimizationRequest.model_validate(request_data)

    def test_out_of_bounds_robot_is_rejected(self):
        request_data = make_request().model_dump()
        request_data["warehouse"]["robots"][0]["row"] = 6
        with self.assertRaises(ValidationError):
            OptimizationRequest.model_validate(request_data)


class OptimizationRouteTests(unittest.TestCase):
    def test_single_available_robot_can_receive_one_pending_task(self):
        robot = [{"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}]
        task = [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Medium", "status": "Pending", "assigned_robot_id": None}]
        result = optimize_with_ga(make_request(robot_specs=robot, task_specs=task))
        self.assertEqual(result.successful_assignments, 1)
        self.assertEqual(result.assignments[0].robot_id, "R1")
        self.assertEqual(result.assignments[0].task_id, "T1")

    def test_ga_assigns_unique_tasks_with_route_metrics(self):
        result = optimize_with_ga(make_request())
        self.assertEqual(result.algorithm, "ga")
        self.assertEqual(result.successful_assignments, 2)
        self.assertEqual(len({item.robot_id for item in result.assignments}), len(result.assignments))
        self.assertEqual(len({item.task_id for item in result.assignments}), len(result.assignments))
        self.assertEqual(result.generations, 3)
        self.assertEqual(len(result.fitness_history), 4)
        self.assertGreater(result.total_estimated_distance, 0)
        self.assertGreaterEqual(result.path_preprocessing_time_ms, 0)

    def test_pso_returns_history_and_iteration_metrics(self):
        result = optimize_with_pso(make_request())
        self.assertEqual(result.algorithm, "pso")
        self.assertEqual(result.successful_assignments, 2)
        self.assertEqual(result.iterations, 3)
        self.assertEqual(len(result.fitness_history), 4)

    def test_no_available_robots_leaves_pending_work_unassigned(self):
        robots = [{"id": "R1", "row": 0, "col": 0, "battery": 70, "status": "BUSY", "current_task_id": "T0"}]
        tasks = [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Critical", "status": "Pending", "assigned_robot_id": None}]
        result = optimize_with_ga(make_request(robot_specs=robots, task_specs=tasks))
        self.assertEqual(result.successful_assignments, 0)
        self.assertEqual(result.unassigned_task_ids, ["T1"])
        self.assertEqual(result.workload_distribution[0].status, "BUSY")

    def test_non_pending_tasks_are_not_optimized(self):
        tasks = [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Assigned", "assigned_robot_id": "R1"}]
        result = optimize_with_pso(make_request(task_specs=tasks))
        self.assertEqual(result.pending_task_count, 0)
        self.assertEqual(result.assignments, [])

    def test_more_pending_tasks_than_robots_are_reported_unassigned(self):
        one_robot = [{"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}]
        tasks = [
            {"id": f"T{i}", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Pending", "assigned_robot_id": None}
            for i in range(3)
        ]
        result = optimize_with_ga(make_request(robot_specs=one_robot, task_specs=tasks))
        self.assertEqual(result.successful_assignments, 1)
        self.assertEqual(len(result.unassigned_task_ids), 2)

    def test_unreachable_task_is_never_assigned(self):
        wall = [(row, 3) for row in range(6)]
        robot = [{"id": "R1", "row": 2, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}]
        task = [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Critical", "status": "Pending", "assigned_robot_id": None}]
        result = optimize_with_pso(make_request(robot_specs=robot, task_specs=task, blocked_cells=wall))
        self.assertEqual(result.assignments, [])
        self.assertEqual(result.unreachable_task_ids, ["T1"])

    def test_busy_and_offline_robots_are_excluded(self):
        robots = [
            {"id": "R1", "row": 0, "col": 0, "battery": 80, "status": "BUSY", "current_task_id": "T0"},
            {"id": "R2", "row": 5, "col": 0, "battery": 0, "status": "OFFLINE", "current_task_id": None},
        ]
        task = [{"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "Medium", "status": "Pending", "assigned_robot_id": None}]
        result = optimize_with_ga(make_request(robot_specs=robots, task_specs=task))
        self.assertEqual(result.assignments, [])
        self.assertEqual([item.robot_id for item in result.workload_distribution], ["R1", "R2"])

    def test_compare_returns_both_algorithm_results_and_dynamic_explanation(self):
        comparison = compare_ga_and_pso(make_request())
        self.assertEqual(comparison.ga.algorithm, "ga")
        self.assertEqual(comparison.pso.algorithm, "pso")
        self.assertIn(comparison.winner, {"ga", "pso", "tie"})
        self.assertIn("fitness", comparison.explanation.lower())

    def test_requests_are_not_mutated(self):
        request = make_request()
        before = copy.deepcopy(request.model_dump())
        optimize_with_ga(request)
        optimize_with_pso(request)
        self.assertEqual(request.model_dump(), before)

    def test_optimizer_endpoints_are_registered(self):
        paths = {route.path for route in app.routes}
        self.assertTrue({
            "/api/v1/optimization/ga",
            "/api/v1/optimization/pso",
            "/api/v1/optimization/compare",
        }.issubset(paths))


if __name__ == "__main__":
    unittest.main()
