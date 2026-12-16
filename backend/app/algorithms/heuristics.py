"""Heuristics used by warehouse pathfinding algorithms."""

from .search_types import Coordinate


def manhattan_distance(left: Coordinate, right: Coordinate) -> int:
    """Admissible distance for four-directional movement with unit edge costs."""
    return abs(left[0] - right[0]) + abs(left[1] - right[1])
