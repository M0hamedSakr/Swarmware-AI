"""Depth-first search for valid, though not necessarily shortest, grid paths."""

from time import perf_counter

from .search_types import Coordinate, SearchEvent, SearchGrid, SearchResult, reconstruct_path


def search(grid: SearchGrid, start: Coordinate, goal: Coordinate) -> SearchResult:
    started_at = perf_counter()
    frontier = [start]
    parents: dict[Coordinate, Coordinate | None] = {start: None}
    visited = [start]
    expanded: list[Coordinate] = []
    events = [SearchEvent("visited", start)]
    found = False

    while frontier:
        current = frontier.pop()
        expanded.append(current)
        events.append(SearchEvent("expanded", current))
        if current == goal:
            found = True
            break

        # Reverse before pushing so the stack explores up, right, down, left.
        for neighbor in reversed(grid.neighbors(current)):
            if neighbor in parents:
                continue
            parents[neighbor] = current
            visited.append(neighbor)
            events.append(SearchEvent("visited", neighbor))
            frontier.append(neighbor)

    elapsed_ms = (perf_counter() - started_at) * 1000
    return SearchResult(
        algorithm="dfs",
        success=found,
        path=reconstruct_path(parents, goal) if found else (),
        visited_nodes=tuple(visited),
        expanded_nodes=tuple(expanded),
        events=tuple(events),
        execution_time_ms=elapsed_ms,
    )
