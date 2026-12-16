"""Unit tests for BFS, DFS, A*, request validation, and the route handler."""

import unittest

from pydantic import ValidationError

from app.algorithms import astar_search, bfs_search, dfs_search
from app.algorithms.search_types import SearchGrid
from app.api.routes.pathfinding import find_warehouse_path
from app.models.pathfinding import PathfindingRequest
from main import app


class SearchAlgorithmTests(unittest.TestCase):
    def assert_valid_path(self, result, grid: SearchGrid, start, goal):
        self.assertTrue(result.success)
        self.assertEqual(result.path[0], start)
        self.assertEqual(result.path[-1], goal)
        self.assertEqual(result.path_length, len(result.path) - 1)
        for cell in result.path:
            self.assertNotIn(cell, grid.blocked_cells)
        for current, following in zip(result.path, result.path[1:]):
            self.assertEqual(abs(current[0] - following[0]) + abs(current[1] - following[1]), 1)

    def test_simple_empty_grid_bfs_shortest_path(self):
        grid = SearchGrid(rows=4, cols=5, blocked_cells=frozenset())
        result = bfs_search(grid, (0, 0), (3, 4))
        self.assert_valid_path(result, grid, (0, 0), (3, 4))
        self.assertEqual(result.path_length, 7)

    def test_grid_with_obstacle_returns_valid_detour(self):
        grid = SearchGrid(rows=5, cols=5, blocked_cells=frozenset({(1, 0), (1, 1), (1, 2)}))
        result = bfs_search(grid, (0, 0), (2, 0))
        self.assert_valid_path(result, grid, (0, 0), (2, 0))
        self.assertGreater(result.path_length, 2)

    def test_start_equals_goal_for_each_algorithm(self):
        grid = SearchGrid(rows=2, cols=2, blocked_cells=frozenset())
        for search in (bfs_search, dfs_search, astar_search):
            with self.subTest(search=search.__module__):
                result = search(grid, (1, 1), (1, 1))
                self.assertTrue(result.success)
                self.assertEqual(result.path, ((1, 1),))
                self.assertEqual(result.path_length, 0)

    def test_unreachable_goal_returns_failure(self):
        grid = SearchGrid(rows=3, cols=3, blocked_cells=frozenset({(1, 0), (1, 1), (1, 2)}))
        for search in (bfs_search, dfs_search, astar_search):
            with self.subTest(search=search.__module__):
                result = search(grid, (0, 1), (2, 1))
                self.assertFalse(result.success)
                self.assertEqual(result.path, ())
                self.assertGreater(len(result.expanded_nodes), 0)

    def test_dfs_returns_a_valid_path(self):
        grid = SearchGrid(rows=5, cols=6, blocked_cells=frozenset({(1, 2), (2, 2), (3, 2)}))
        result = dfs_search(grid, (0, 0), (4, 5))
        self.assert_valid_path(result, grid, (0, 0), (4, 5))

    def test_bfs_and_astar_are_optimal_when_multiple_routes_exist(self):
        grid = SearchGrid(rows=7, cols=8, blocked_cells=frozenset({(2, 2), (2, 3), (2, 4), (3, 4)}))
        bfs_result = bfs_search(grid, (0, 0), (6, 7))
        astar_result = astar_search(grid, (0, 0), (6, 7))
        self.assert_valid_path(bfs_result, grid, (0, 0), (6, 7))
        self.assert_valid_path(astar_result, grid, (0, 0), (6, 7))
        self.assertEqual(astar_result.path_length, bfs_result.path_length)

    def test_search_traces_contain_real_visited_and_expanded_nodes(self):
        grid = SearchGrid(rows=3, cols=3, blocked_cells=frozenset())
        result = bfs_search(grid, (0, 0), (1, 1))
        self.assertEqual(result.visited_nodes[0], (0, 0))
        self.assertEqual(result.expanded_nodes[0], (0, 0))
        self.assertEqual(len(result.visited_nodes), sum(event.kind == "visited" for event in result.events))
        self.assertEqual(len(result.expanded_nodes), sum(event.kind == "expanded" for event in result.events))
        self.assertGreaterEqual(result.execution_time_ms, 0)


class PathfindingRequestTests(unittest.TestCase):
    def base_request(self):
        return {
            "algorithm": "astar",
            "warehouse": {"rows": 4, "cols": 4, "blocked_cells": []},
            "start": {"row": 0, "col": 0},
            "goal": {"row": 3, "col": 3},
        }

    def test_invalid_coordinates_are_rejected(self):
        payload = self.base_request()
        payload["goal"] = {"row": 4, "col": 0}
        with self.assertRaises(ValidationError):
            PathfindingRequest.model_validate(payload)

    def test_blocked_start_and_goal_are_rejected(self):
        for field in ("start", "goal"):
            payload = self.base_request()
            point = payload[field]
            payload["warehouse"]["blocked_cells"] = [point]
            with self.subTest(field=field), self.assertRaises(ValidationError):
                PathfindingRequest.model_validate(payload)

    def test_invalid_algorithm_name_is_rejected(self):
        payload = self.base_request()
        payload["algorithm"] = "dijkstra"
        with self.assertRaises(ValidationError):
            PathfindingRequest.model_validate(payload)

    def test_route_handler_returns_computed_result_and_trace(self):
        request = PathfindingRequest.model_validate(self.base_request())
        response = find_warehouse_path(request)
        self.assertTrue(response.success)
        self.assertEqual(response.algorithm.value, "astar")
        self.assertEqual(response.path_length, 6)
        self.assertEqual(response.visited_count, len(response.visited_nodes))
        self.assertEqual(response.expanded_count, len(response.expanded_nodes))
        self.assertTrue(response.events)

    def test_versioned_pathfinding_endpoint_is_registered(self):
        self.assertIn("/api/v1/pathfinding/find", app.openapi()["paths"])


if __name__ == "__main__":
    unittest.main()
