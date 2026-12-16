"""A* search using Manhattan distance and a heap-based open set."""

from heapq import heappop, heappush
from itertools import count
from time import perf_counter

from .heuristics import manhattan_distance
from .search_types import Coordinate, SearchEvent, SearchGrid, SearchResult, reconstruct_path


def search(grid: SearchGrid, start: Coordinate, goal: Coordinate) -> SearchResult:
    started_at = perf_counter()
    sequence = count()
    start_h = manhattan_distance(start, goal)
    open_set: list[tuple[int, int, int, Coordinate]] = []
    heappush(open_set, (start_h, start_h, next(sequence), start))
    parents: dict[Coordinate, Coordinate | None] = {start: None}
    g_scores = {start: 0}
    visited = [start]
    visited_set = {start}
    expanded: list[Coordinate] = []
    events = [SearchEvent("visited", start)]
    closed: set[Coordinate] = set()
    found = False

    while open_set:
        _f_score, _h_score, _order, current = heappop(open_set)
        if current in closed:
            continue

        closed.add(current)
        expanded.append(current)
        events.append(SearchEvent("expanded", current))
        if current == goal:
            found = True
            break

        current_g = g_scores[current]
        for neighbor in grid.neighbors(current):
            tentative_g = current_g + 1
            if tentative_g >= g_scores.get(neighbor, float("inf")):
                continue

            parents[neighbor] = current
            g_scores[neighbor] = tentative_g
            if neighbor not in visited_set:
                visited_set.add(neighbor)
                visited.append(neighbor)
                events.append(SearchEvent("visited", neighbor))

            heuristic = manhattan_distance(neighbor, goal)
            heappush(
                open_set,
                (tentative_g + heuristic, heuristic, next(sequence), neighbor),
            )

    elapsed_ms = (perf_counter() - started_at) * 1000
    return SearchResult(
        algorithm="astar",
        success=found,
        path=reconstruct_path(parents, goal) if found else (),
        visited_nodes=tuple(visited),
        expanded_nodes=tuple(expanded),
        events=tuple(events),
        execution_time_ms=elapsed_ms,
    )
