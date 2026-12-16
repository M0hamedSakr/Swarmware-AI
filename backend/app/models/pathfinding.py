"""Typed request and response models for grid pathfinding."""

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class PathfindingAlgorithm(str, Enum):
    ASTAR = "astar"
    BFS = "bfs"
    DFS = "dfs"


class GridCoordinate(BaseModel):
    row: int = Field(ge=0)
    col: int = Field(ge=0)


class PathfindingWarehouse(BaseModel):
    rows: int = Field(ge=1, le=50)
    cols: int = Field(ge=1, le=50)
    blocked_cells: list[GridCoordinate] = Field(default_factory=list)

    @model_validator(mode="after")
    def blocked_cells_are_inside_grid(self) -> "PathfindingWarehouse":
        for cell in self.blocked_cells:
            if cell.row >= self.rows or cell.col >= self.cols:
                raise ValueError(
                    f"Blocked cell ({cell.row}, {cell.col}) is outside the "
                    f"{self.rows} × {self.cols} warehouse grid."
                )
        return self


class PathfindingRequest(BaseModel):
    algorithm: PathfindingAlgorithm
    warehouse: PathfindingWarehouse
    start: GridCoordinate
    goal: GridCoordinate

    @model_validator(mode="after")
    def positions_are_valid(self) -> "PathfindingRequest":
        for label, point in (("Start", self.start), ("Goal", self.goal)):
            if point.row >= self.warehouse.rows or point.col >= self.warehouse.cols:
                raise ValueError(
                    f"{label} cell ({point.row}, {point.col}) is outside the "
                    f"{self.warehouse.rows} × {self.warehouse.cols} warehouse grid."
                )
            if point in self.warehouse.blocked_cells:
                raise ValueError(f"{label} cell ({point.row}, {point.col}) is blocked.")
        return self


class SearchEventResponse(BaseModel):
    kind: Literal["visited", "expanded"]
    cell: GridCoordinate


class PathfindingResponse(BaseModel):
    algorithm: PathfindingAlgorithm
    success: bool
    path: list[GridCoordinate]
    visited_nodes: list[GridCoordinate]
    expanded_nodes: list[GridCoordinate]
    visited_count: int
    expanded_count: int
    path_length: int
    execution_time_ms: float
    events: list[SearchEventResponse]
    message: str | None = None
