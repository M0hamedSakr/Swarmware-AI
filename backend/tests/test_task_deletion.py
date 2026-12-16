"""Task queue deletion, active-task safety, and optimizer synchronization tests."""

import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.models.optimization import OptimizationRequest
from app.models.simulation import SimulationStartRequest, SimulationStatus
from app.models.simulation import SimulationTask
from app.models.task_queue import TaskQueueInitializationRequest
from app.simulation.coordination import SimulationConflictError, SimulationCoordinator, SimulationNotFoundError
from main import app


def make_request(*, tasks, allocation="NEAREST"):
    rows, cols = 6, 8
    cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
    pickups = [
        {"id": "P1", "row": 0, "col": 1},
        {"id": "P2", "row": 5, "col": 1},
    ]
    dropoffs = [
        {"id": "D1", "row": 0, "col": 7},
        {"id": "D2", "row": 5, "col": 7},
    ]
    for point in pickups:
        cells[point["row"]][point["col"]] = "PICKUP"
    for point in dropoffs:
        cells[point["row"]][point["col"]] = "DROPOFF"
    return SimulationStartRequest.model_validate({
        "warehouse": {
            "rows": rows,
            "cols": cols,
            "cells": cells,
            "pickup_points": [dict(point, type="PICKUP") for point in pickups],
            "dropoff_points": [dict(point, type="DROPOFF") for point in dropoffs],
            "robots": [{
                "id": "R1", "row": 0, "col": 0, "battery": 90,
                "status": "AVAILABLE", "current_task_id": None,
            }],
        },
        "tasks": tasks,
        "pathfinding_algorithm": "astar",
        "allocation_algorithm": allocation,
        "optimizer_parameters": {
            "population_size": 4,
            "generations": 1,
            "iterations": 1,
            "seed": 11,
        },
        "speed_ms": 100,
    })


def task(task_id, pickup="P1", dropoff="D1", status="Pending", assigned_robot_id=None):
    return {
        "id": task_id,
        "pickup_location": pickup,
        "dropoff_location": dropoff,
        "priority": "High",
        "status": status,
        "assigned_robot_id": assigned_robot_id,
        "created_at": "12:00",
    }


class TaskDeletionTests(unittest.TestCase):
    def setUp(self):
        self.coordinator = SimulationCoordinator()

    def test_delete_pending_task_removes_it_from_session_and_reset_snapshot(self):
        started = self.coordinator.start(make_request(tasks=[task("T-PENDING")]))

        remaining, updated = self.coordinator.delete_task("T-PENDING", started.simulation_id)

        self.assertEqual(remaining, [])
        self.assertEqual(updated.tasks, [])
        self.assertEqual(self.coordinator.get_state(started.simulation_id).tasks, [])
        self.assertEqual(self.coordinator.reset(started.simulation_id).tasks, [])
        self.assertEqual(self.coordinator.step(started.simulation_id).tasks, [])

    def test_delete_completed_task_recalculates_current_analytics(self):
        started = self.coordinator.start(make_request(tasks=[task("T-COMPLETED")]))
        state = started
        for _ in range(40):
            state = self.coordinator.step(started.simulation_id)
            if state.status == SimulationStatus.COMPLETED:
                break
        self.assertEqual(state.tasks[0].status, "Completed")

        self.coordinator.delete_task("T-COMPLETED", started.simulation_id)

        analytics = next(
            run for run in self.coordinator.analytics().current_runs
            if run.simulation_id == started.simulation_id
        )
        self.assertEqual(analytics.task_total, 0)
        self.assertEqual(analytics.completed_tasks, 0)
        self.assertEqual(analytics.completion_rate, 0)
        self.assertEqual(analytics.average_task_completion_seconds, None)
        self.assertEqual(analytics.robots[0].completed_tasks, 0)
        self.assertIsNone(analytics.robots[0].average_task_seconds)
        self.assertTrue(all(event.task_id != "T-COMPLETED" for event in analytics.events))

    def test_active_task_deletion_is_rejected_without_changing_robot_assignment(self):
        started = self.coordinator.start(make_request(tasks=[task("T-ACTIVE")]))
        active = self.coordinator.step(started.simulation_id)
        self.assertEqual(active.tasks[0].status, "Assigned")

        with self.assertRaisesRegex(SimulationConflictError, "active.*cannot currently be deleted"):
            self.coordinator.delete_task("T-ACTIVE", started.simulation_id)

        from app.api.routes import tasks as tasks_route

        with patch.object(tasks_route, "coordinator", self.coordinator):
            with self.assertRaises(HTTPException) as raised:
                tasks_route.delete_task("T-ACTIVE", started.simulation_id)
            self.assertEqual(raised.exception.status_code, 409)
            self.assertIn("cannot currently be deleted", raised.exception.detail)

        unchanged = self.coordinator.get_state(started.simulation_id)
        self.assertEqual(unchanged.tasks[0].id, "T-ACTIVE")
        self.assertEqual(unchanged.warehouse.robots[0].current_task_id, "T-ACTIVE")

    def test_unknown_task_returns_not_found_and_api_reports_404(self):
        from app.api.routes import tasks as tasks_route

        with patch.object(tasks_route, "coordinator", self.coordinator):
            with self.assertRaises(HTTPException) as raised:
                tasks_route.delete_task("T-MISSING", simulation_id=None)
            self.assertEqual(raised.exception.status_code, 404)
        with self.assertRaises(SimulationNotFoundError):
            self.coordinator.delete_task("T-MISSING")

    def test_delete_api_updates_queue_and_repeat_delete_returns_404(self):
        from app.api.routes import tasks as tasks_route

        with patch.object(tasks_route, "coordinator", self.coordinator):
            initialized = tasks_route.initialize_task_queue(TaskQueueInitializationRequest(
                tasks=[SimulationTask.model_validate(task("T-API"))],
            ))
            self.assertEqual([item.id for item in initialized.tasks], ["T-API"])
            deleted = tasks_route.delete_task("T-API", simulation_id=None)
            self.assertTrue(deleted.deleted)
            self.assertEqual(deleted.tasks, [])
            with self.assertRaises(HTTPException) as raised:
                tasks_route.delete_task("T-API", simulation_id=None)
            self.assertEqual(raised.exception.status_code, 404)

        paths = {route.path for route in app.routes}
        self.assertIn("/api/v1/tasks/initialize", paths)
        self.assertIn("/api/v1/tasks/{task_id}", paths)

    def test_ga_and_pso_cannot_reassign_a_deleted_pending_task(self):
        for algorithm in ("GA", "PSO"):
            with self.subTest(algorithm=algorithm):
                coordinator = SimulationCoordinator()
                request = make_request(
                    tasks=[task("T-ONE", "P1", "D1"), task("T-DELETE", "P2", "D2")],
                    allocation=algorithm,
                )
                started = coordinator.start(request)
                state = coordinator.step(started.simulation_id)
                pending = next(item for item in state.tasks if item.status == "Pending")
                coordinator.delete_task(pending.id, started.simulation_id)

                seen_events: list[str] = []
                for _ in range(50):
                    state = coordinator.step(started.simulation_id)
                    seen_events.extend(state.events)
                    if state.status == SimulationStatus.COMPLETED:
                        break

                self.assertNotIn(pending.id, {item.id for item in state.tasks})
                self.assertFalse(any(pending.id in event for event in seen_events))

                stale_input = OptimizationRequest.model_validate({
                    "warehouse": request.warehouse,
                    "tasks": request.tasks,
                    "parameters": request.optimizer_parameters,
                })
                filtered = coordinator.filter_deleted_tasks(stale_input)
                self.assertNotIn(pending.id, {item.id for item in filtered.tasks})


if __name__ == "__main__":
    unittest.main()
