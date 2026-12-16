"""Dispatch pathfinding requests to independent search implementations."""

from . import astar, bfs, dfs
from .search_types import Coordinate, SearchGrid, SearchResult
from ..models.pathfinding import PathfindingAlgorithm, PathfindingRequest

SEARCHERS = {
    PathfindingAlgorithm.ASTAR: astar.search,
    PathfindingAlgorithm.BFS: bfs.search,
    PathfindingAlgorithm.DFS: dfs.search,
}


def find_path(request: PathfindingRequest) -> SearchResult:
    blocked = frozenset((cell.row, cell.col) for cell in request.warehouse.blocked_cells)
    grid = SearchGrid(
        rows=request.warehouse.rows,
        cols=request.warehouse.cols,
        blocked_cells=blocked,
    )
    start: Coordinate = (request.start.row, request.start.col)
    goal: Coordinate = (request.goal.row, request.goal.col)
    return SEARCHERS[request.algorithm](grid, start, goal)
