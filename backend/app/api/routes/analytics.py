"""Recorded simulation analytics, fair pathfinding comparisons, and CSV export."""

from fastapi import APIRouter
from fastapi.responses import Response

from app.analytics_export import analytics_to_csv
from app.analytics_store import fingerprint, record_pathfinding
from app.algorithms.pathfinding_service import find_path
from app.models.analytics import (
    AnalyticsResponse,
    PathfindingComparisonRecord,
    PathfindingComparisonRequest,
)
from app.models.pathfinding import (
    GridCoordinate,
    PathfindingAlgorithm,
    PathfindingRequest,
    PathfindingResponse,
    SearchEventResponse,
)
from app.simulation.coordination import coordinator

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("", response_model=AnalyticsResponse, summary="Get recorded simulation and comparison analytics")
def get_analytics() -> AnalyticsResponse:
    return coordinator.analytics()


@router.post("/pathfinding/compare", response_model=PathfindingComparisonRecord, summary="Compare BFS, DFS, and A* on the same input")
def compare_pathfinders(request: PathfindingComparisonRequest) -> PathfindingComparisonRecord:
    algorithms = (PathfindingAlgorithm.BFS, PathfindingAlgorithm.DFS, PathfindingAlgorithm.ASTAR)
    results: list[PathfindingResponse] = []
    for algorithm in algorithms:
        run_request = PathfindingRequest(
            algorithm=algorithm,
            warehouse=request.warehouse,
            start=request.start,
            goal=request.goal,
        )
        outcome = find_path(run_request)
        point = lambda item: GridCoordinate(row=item[0], col=item[1])
        results.append(PathfindingResponse(
            algorithm=algorithm,
            success=outcome.success,
            path=[point(item) for item in outcome.path],
            visited_nodes=[point(item) for item in outcome.visited_nodes],
            expanded_nodes=[point(item) for item in outcome.expanded_nodes],
            visited_count=len(outcome.visited_nodes),
            expanded_count=len(outcome.expanded_nodes),
            path_length=outcome.path_length,
            execution_time_ms=outcome.execution_time_ms,
            events=[SearchEventResponse(kind=event.kind, cell=point(event.cell)) for event in outcome.events],
            message=None if outcome.success else "No path exists between the selected cells.",
        ))
    record = PathfindingComparisonRecord(
        scenario_id=request.scenario_id,
        warehouse=request.warehouse,
        start=request.start,
        goal=request.goal,
        input_fingerprint=fingerprint({
            "warehouse": request.warehouse.model_dump(mode="json"),
            "start": request.start.model_dump(mode="json"),
            "goal": request.goal.model_dump(mode="json"),
        }),
        results=results,
    )
    record_pathfinding(record)
    return record


@router.get("/export.csv", response_model=None, summary="Download recorded analytics as CSV")
def export_analytics_csv() -> Response:
    csv_data = analytics_to_csv(coordinator.analytics())
    return Response(
        content=csv_data,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=swarmware-analytics.csv"},
    )
