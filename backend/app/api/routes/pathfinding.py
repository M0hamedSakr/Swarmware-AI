"""HTTP endpoints for grid pathfinding."""

from fastapi import APIRouter

from app.algorithms.pathfinding_service import find_path
from app.models.pathfinding import (
    GridCoordinate,
    PathfindingRequest,
    PathfindingResponse,
    SearchEventResponse,
)

router = APIRouter(prefix="/pathfinding", tags=["Pathfinding"])


@router.post("/find", response_model=PathfindingResponse, summary="Find a warehouse path")
def find_warehouse_path(request: PathfindingRequest) -> PathfindingResponse:
    """Run BFS, DFS, or A* and return the real exploration trace and route."""
    result = find_path(request)
    to_coordinate = lambda point: GridCoordinate(row=point[0], col=point[1])
    return PathfindingResponse(
        algorithm=request.algorithm,
        success=result.success,
        path=[to_coordinate(point) for point in result.path],
        visited_nodes=[to_coordinate(point) for point in result.visited_nodes],
        expanded_nodes=[to_coordinate(point) for point in result.expanded_nodes],
        visited_count=len(result.visited_nodes),
        expanded_count=len(result.expanded_nodes),
        path_length=result.path_length,
        execution_time_ms=result.execution_time_ms,
        events=[
            SearchEventResponse(kind=event.kind, cell=to_coordinate(event.cell))
            for event in result.events
        ],
        message=None if result.success else "No path exists between the selected cells.",
    )
