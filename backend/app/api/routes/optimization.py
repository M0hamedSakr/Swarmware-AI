"""HTTP endpoints for GA and PSO task-allocation recommendations."""

from fastapi import APIRouter

from app.analytics_service import scenario_id_for
from app.analytics_store import fingerprint, record_allocation
from app.algorithms.optimization_service import compare_optimizers, run_ga, run_pso
from app.models.analytics import AllocationComparisonRecord
from app.models.optimization import OptimizationComparison, OptimizationRequest, OptimizationResult
from app.simulation.coordination import coordinator

router = APIRouter(prefix="/optimization", tags=["Task Allocation Optimization"])


@router.post("/ga", response_model=OptimizationResult, summary="Optimize task allocation with GA")
def optimize_with_ga(request: OptimizationRequest) -> OptimizationResult:
    return run_ga(coordinator.filter_deleted_tasks(request))


@router.post("/pso", response_model=OptimizationResult, summary="Optimize task allocation with PSO")
def optimize_with_pso(request: OptimizationRequest) -> OptimizationResult:
    return run_pso(coordinator.filter_deleted_tasks(request))


@router.post("/compare", response_model=OptimizationComparison, summary="Compare GA and PSO allocations")
def compare_ga_and_pso(request: OptimizationRequest) -> OptimizationComparison:
    request = coordinator.filter_deleted_tasks(request)
    scenario_id = request.scenario_id or scenario_id_for(request.warehouse, request.tasks)
    comparison = compare_optimizers(request)
    comparison.scenario_id = scenario_id
    record_allocation(AllocationComparisonRecord(
        scenario_id=scenario_id,
        input_fingerprint=fingerprint(request),
        comparison=comparison,
    ))
    return comparison
