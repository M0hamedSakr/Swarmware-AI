"""FastAPI controls for stateful multi-robot simulation sessions."""

from fastapi import APIRouter, HTTPException, Query

from app.models.simulation import (
    SimulationCommandRequest,
    SimulationStartRequest,
    SimulationStateResponse,
)
from app.simulation.coordination import (
    SimulationConflictError,
    SimulationNotFoundError,
    coordinator,
)

router = APIRouter(prefix="/simulation", tags=["Multi-Robot Simulation"])


def _execute(action, *args):
    try:
        return action(*args)
    except SimulationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except SimulationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.post("/start", response_model=SimulationStateResponse, summary="Start a coordinated simulation")
def start_simulation(request: SimulationStartRequest) -> SimulationStateResponse:
    return coordinator.start(request)


@router.post("/pause", response_model=SimulationStateResponse, summary="Pause a simulation")
def pause_simulation(request: SimulationCommandRequest) -> SimulationStateResponse:
    return _execute(coordinator.pause, request.simulation_id)


@router.post("/resume", response_model=SimulationStateResponse, summary="Resume a paused simulation")
def resume_simulation(request: SimulationCommandRequest) -> SimulationStateResponse:
    return _execute(coordinator.resume, request.simulation_id)


@router.post("/step", response_model=SimulationStateResponse, summary="Advance exactly one simulation tick")
def step_simulation(request: SimulationCommandRequest) -> SimulationStateResponse:
    return _execute(coordinator.step, request.simulation_id)


@router.post("/reset", response_model=SimulationStateResponse, summary="Restore the simulation start snapshot")
def reset_simulation(request: SimulationCommandRequest) -> SimulationStateResponse:
    return _execute(coordinator.reset, request.simulation_id)


@router.get("/state", response_model=SimulationStateResponse, summary="Get the current simulation state")
def get_simulation_state(
    simulation_id: str | None = Query(default=None),
) -> SimulationStateResponse:
    return _execute(coordinator.get_state, simulation_id)
