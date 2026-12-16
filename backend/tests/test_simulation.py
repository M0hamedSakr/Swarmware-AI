"""Tests for synchronized robot movement, task actions, reservations, and reset."""

import unittest

from app.models.simulation import SimulationStartRequest, SimulationStatus
from app.simulation.coordination import SimulationCoordinator
from main import app


def make_request(*, robots, tasks, pickups, dropoffs, blocked=(), algorithm="NEAREST"):
    rows, cols = 6, 8
    cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
    for point in pickups:
        cells[point["row"]][point["col"]] = "PICKUP"
    for point in dropoffs:
        cells[point["row"]][point["col"]] = "DROPOFF"
    for row, col in blocked:
        cells[row][col] = "OBSTACLE"
    return SimulationStartRequest.model_validate({
        "warehouse": {
            "rows": rows,
            "cols": cols,
            "cells": cells,
            "pickup_points": [dict(point, type="PICKUP") for point in pickups],
            "dropoff_points": [dict(point, type="DROPOFF") for point in dropoffs],
            "robots": robots,
        },
        "tasks": tasks,
        "pathfinding_algorithm": "astar",
        "allocation_algorithm": algorithm,
        "optimizer_parameters": {
            "population_size": 4,
            "generations": 1,
            "iterations": 1,
            "seed": 11,
        },
        "speed_ms": 100,
    })


def robot(robot_id, row, col, status="AVAILABLE", current_task_id=None):
    return {
        "id": robot_id,
        "row": row,
        "col": col,
        "battery": 90,
        "status": status,
        "current_task_id": current_task_id,
    }


def task(task_id, pickup, dropoff, status="Pending", robot_id=None):
    return {
        "id": task_id,
        "pickup_location": pickup,
        "dropoff_location": dropoff,
        "priority": "High",
        "status": status,
        "assigned_robot_id": robot_id,
        "created_at": "12:00",
    }


def run_until_done(coordinator, session_id, limit=40):
    state = coordinator.get_state(session_id)
    for _ in range(limit):
        if state.status == SimulationStatus.COMPLETED:
            return state
        state = coordinator.step(session_id)
    return state


class SimulationCoordinationTests(unittest.TestCase):
    def setUp(self):
        self.coordinator = SimulationCoordinator()

    def test_one_robot_moves_to_pickup_delivers_and_becomes_available(self):
        request = make_request(
            robots=[robot("R1", 0, 0)],
            tasks=[task("T1", "P1", "D1")],
            pickups=[{"id": "P1", "row": 1, "col": 1}],
            dropoffs=[{"id": "D1", "row": 4, "col": 6}],
        )
        started = self.coordinator.start(request)
        final = run_until_done(self.coordinator, started.simulation_id)
        self.assertEqual(final.status, SimulationStatus.COMPLETED)
        self.assertEqual(final.tasks[0].status, "Completed")
        self.assertIsNone(final.warehouse.robots[0].current_task_id)
        self.assertEqual(final.warehouse.robots[0].status, "AVAILABLE")
        self.assertEqual(final.robots[0].state, "Available")
        self.assertEqual(final.robots[0].delivered_count, 1)
        combined_events = " ".join(final.event_log)
        self.assertIn("reached pickup", combined_events)
        self.assertIn("picked up item", combined_events)
        self.assertIn("reached drop-off", combined_events)
        self.assertIn("completed delivery", combined_events)

    def test_multiple_robots_move_in_the_same_synchronized_step(self):
        request = make_request(
            robots=[robot("R1", 0, 0), robot("R2", 5, 0)],
            tasks=[task("T1", "P1", "D1"), task("T2", "P2", "D2")],
            pickups=[{"id": "P1", "row": 0, "col": 4}, {"id": "P2", "row": 5, "col": 4}],
            dropoffs=[{"id": "D1", "row": 0, "col": 7}, {"id": "D2", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        state = self.coordinator.step(started.simulation_id)
        self.assertEqual(state.distance_travelled, 2)
        self.assertEqual({robot.id: (robot.row, robot.col) for robot in state.warehouse.robots}, {
            "R1": (0, 1), "R2": (5, 1),
        })

    def test_two_robots_requesting_same_cell_are_arbitrated(self):
        request = make_request(
            robots=[robot("R1", 2, 0, "BUSY", "T1"), robot("R2", 2, 2, "BUSY", "T2")],
            tasks=[task("T1", "P1", "D1", "Assigned", "R1"), task("T2", "P1", "D2", "Assigned", "R2")],
            pickups=[{"id": "P1", "row": 2, "col": 1}],
            dropoffs=[{"id": "D1", "row": 0, "col": 7}, {"id": "D2", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        state = self.coordinator.step(started.simulation_id)
        positions = {robot.id: (robot.row, robot.col) for robot in state.warehouse.robots}
        self.assertEqual(positions["R1"], (2, 1))
        self.assertEqual(positions["R2"], (2, 2))
        self.assertGreaterEqual(state.collision_holds, 1)
        self.assertEqual(state.robots[1].state, "Waiting")

    def test_repeated_contention_never_creates_overlapping_positions(self):
        request = make_request(
            robots=[robot("R1", 2, 0, "BUSY", "T1"), robot("R2", 2, 2, "BUSY", "T2")],
            tasks=[task("T1", "P1", "D1", "Assigned", "R1"), task("T2", "P1", "D2", "Assigned", "R2")],
            pickups=[{"id": "P1", "row": 2, "col": 1}],
            dropoffs=[{"id": "D1", "row": 0, "col": 7}, {"id": "D2", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        for _ in range(35):
            state = self.coordinator.step(started.simulation_id)
            positions = [(robot.row, robot.col) for robot in state.warehouse.robots]
            self.assertEqual(len(positions), len(set(positions)))
            if state.status == SimulationStatus.COMPLETED:
                break
        self.assertEqual(state.status, SimulationStatus.COMPLETED)
        self.assertEqual(state.completed_task_count, 2)

    def test_two_robots_cannot_swap_positions_in_one_tick(self):
        request = make_request(
            robots=[robot("R1", 2, 2, "BUSY", "T1"), robot("R2", 2, 3, "BUSY", "T2")],
            tasks=[task("T1", "P2", "D1", "Assigned", "R1"), task("T2", "P1", "D2", "Assigned", "R2")],
            pickups=[{"id": "P1", "row": 2, "col": 2}, {"id": "P2", "row": 2, "col": 3}],
            dropoffs=[{"id": "D1", "row": 0, "col": 7}, {"id": "D2", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        state = self.coordinator.step(started.simulation_id)
        self.assertEqual({robot.id: (robot.row, robot.col) for robot in state.warehouse.robots}, {
            "R1": (2, 2), "R2": (2, 3),
        })
        self.assertEqual(state.collision_holds, 2)

    def test_robot_waits_for_an_occupied_cell_then_recalculates_and_resumes(self):
        request = make_request(
            robots=[robot("R1", 2, 0), robot("R2", 2, 1, "OFFLINE")],
            tasks=[task("T1", "P1", "D1")],
            pickups=[{"id": "P1", "row": 2, "col": 4}],
            dropoffs=[{"id": "D1", "row": 4, "col": 6}],
        )
        started = self.coordinator.start(request)
        first = self.coordinator.step(started.simulation_id)
        self.assertEqual(first.robots[0].state, "Waiting")
        self.assertEqual((first.warehouse.robots[0].row, first.warehouse.robots[0].col), (2, 0))
        self.coordinator.step(started.simulation_id)
        resumed = self.coordinator.step(started.simulation_id)
        self.assertNotEqual((resumed.warehouse.robots[0].row, resumed.warehouse.robots[0].col), (2, 0))
        self.assertIn("recalculated a yielding route", " ".join(resumed.events))

    def test_one_active_task_per_robot_during_repeated_steps(self):
        request = make_request(
            robots=[robot("R1", 0, 0), robot("R2", 5, 0)],
            tasks=[task("T1", "P1", "D1"), task("T2", "P2", "D2"), task("T3", "P1", "D2")],
            pickups=[{"id": "P1", "row": 0, "col": 3}, {"id": "P2", "row": 5, "col": 3}],
            dropoffs=[{"id": "D1", "row": 0, "col": 7}, {"id": "D2", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        for _ in range(40):
            state = self.coordinator.step(started.simulation_id)
            active_robot_tasks = [robot.current_task_id for robot in state.warehouse.robots if robot.current_task_id]
            self.assertEqual(len(active_robot_tasks), len(set(active_robot_tasks)))
            self.assertLessEqual(len(active_robot_tasks), len(state.warehouse.robots))
            if state.status == SimulationStatus.COMPLETED:
                break
        self.assertEqual(state.status, SimulationStatus.COMPLETED)
        self.assertEqual(state.completed_task_count, 3)

    def test_reset_restores_starting_positions_tasks_and_configuration(self):
        request = make_request(
            robots=[robot("R1", 0, 0)],
            tasks=[task("T1", "P1", "D1")],
            pickups=[{"id": "P1", "row": 0, "col": 3}],
            dropoffs=[{"id": "D1", "row": 5, "col": 7}],
            blocked=[(2, 2), (3, 2)],
        )
        started = self.coordinator.start(request)
        self.coordinator.step(started.simulation_id)
        reset = self.coordinator.reset(started.simulation_id)
        self.assertEqual(reset.status, SimulationStatus.PAUSED)
        self.assertEqual(reset.tick, 0)
        self.assertEqual((reset.warehouse.robots[0].row, reset.warehouse.robots[0].col), (0, 0))
        self.assertEqual(reset.tasks[0].status, "Pending")
        self.assertEqual(reset.warehouse.cells[2][2], "OBSTACLE")
        self.assertEqual(reset.reserved_cells, [])

    def test_paths_stay_in_bounds_and_avoid_shelves_and_obstacles(self):
        request = make_request(
            robots=[robot("R1", 0, 0)],
            tasks=[task("T1", "P1", "D1")],
            pickups=[{"id": "P1", "row": 0, "col": 5}],
            dropoffs=[{"id": "D1", "row": 5, "col": 7}],
            blocked=[(row, 2) for row in range(5)],
        )
        started = self.coordinator.start(request)
        for _ in range(30):
            state = self.coordinator.step(started.simulation_id)
            for robot_state in state.warehouse.robots:
                self.assertTrue(0 <= robot_state.row < state.warehouse.rows)
                self.assertTrue(0 <= robot_state.col < state.warehouse.cols)
                self.assertNotIn(state.warehouse.cells[robot_state.row][robot_state.col], {"SHELF", "OBSTACLE"})
            for detail in state.robots:
                for point in detail.planned_path:
                    self.assertTrue(0 <= point.row < state.warehouse.rows)
                    self.assertTrue(0 <= point.col < state.warehouse.cols)
                    self.assertNotIn(state.warehouse.cells[point.row][point.col], {"SHELF", "OBSTACLE"})
            if state.status == SimulationStatus.COMPLETED:
                break
        self.assertEqual(state.status, SimulationStatus.COMPLETED)

    def test_pause_resume_state_and_simulation_routes(self):
        request = make_request(
            robots=[robot("R1", 0, 0)],
            tasks=[task("T1", "P1", "D1")],
            pickups=[{"id": "P1", "row": 0, "col": 3}],
            dropoffs=[{"id": "D1", "row": 5, "col": 7}],
        )
        started = self.coordinator.start(request)
        paused = self.coordinator.pause(started.simulation_id)
        self.assertEqual(paused.status, SimulationStatus.PAUSED)
        resumed = self.coordinator.resume(started.simulation_id)
        self.assertEqual(resumed.status, SimulationStatus.RUNNING)
        paths = {route.path for route in app.routes}
        self.assertTrue({
            "/api/v1/simulation/start",
            "/api/v1/simulation/pause",
            "/api/v1/simulation/resume",
            "/api/v1/simulation/step",
            "/api/v1/simulation/reset",
            "/api/v1/simulation/state",
        }.issubset(paths))


if __name__ == "__main__":
    unittest.main()
