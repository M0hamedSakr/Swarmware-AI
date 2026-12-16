"""Shared grid and result types for warehouse search algorithms."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Coordinate = tuple[int, int]
EventKind = Literal["visited", "expanded"]


@dataclass(frozen=True, slots=True)
class SearchGrid:
    rows: int
    cols: int
    blocked_cells: frozenset[Coordinate]

    def neighbors(self, cell: Coordinate) -> tuple[Coordinate, ...]:
        """Return walkable neighbors in fixed up/right/down/left order."""
        row, col = cell
        candidates = (
            (row - 1, col),
            (row, col + 1),
            (row + 1, col),
            (row, col - 1),
        )
        return tuple(
            point
            for point in candidates
            if 0 <= point[0] < self.rows
            and 0 <= point[1] < self.cols
            and point not in self.blocked_cells
        )


@dataclass(frozen=True, slots=True)
class SearchEvent:
    kind: EventKind
    cell: Coordinate


@dataclass(frozen=True, slots=True)
class SearchResult:
    algorithm: str
    success: bool
    path: tuple[Coordinate, ...]
    visited_nodes: tuple[Coordinate, ...]
    expanded_nodes: tuple[Coordinate, ...]
    events: tuple[SearchEvent, ...]
    execution_time_ms: float

    @property
    def path_length(self) -> int:
        """Number of grid moves, excluding the starting cell."""
        return max(0, len(self.path) - 1)


def reconstruct_path(
    parents: dict[Coordinate, Coordinate | None], goal: Coordinate
) -> tuple[Coordinate, ...]:
    path: list[Coordinate] = []
    current: Coordinate | None = goal
    while current is not None:
        path.append(current)
        current = parents[current]
    path.reverse()
    return tuple(path)
