"""CRUD endpoints for the process-local warehouse task queue."""

from fastapi import APIRouter, HTTPException, Query

from app.models.simulation import SimulationTask
from app.models.task_queue import (
    TaskDeletionResponse,
    TaskQueueInitializationRequest,
    TaskQueueResponse,
    TaskUpdateRequest,
)
from app.simulation.coordination import (
    SimulationConflictError,
    SimulationNotFoundError,
    coordinator,
)

router = APIRouter(prefix="/tasks", tags=["Warehouse Tasks"])


def _execute(action, *args, **kwargs):
    try:
        return action(*args, **kwargs)
    except SimulationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except SimulationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.post("/initialize", response_model=TaskQueueResponse, summary="Initialize or retrieve the task queue")
def initialize_task_queue(request: TaskQueueInitializationRequest) -> TaskQueueResponse:
    return TaskQueueResponse(tasks=coordinator.initialize_task_queue(request.tasks))


@router.post("", response_model=SimulationTask, status_code=201, summary="Create a delivery task")
def create_task(task: SimulationTask) -> SimulationTask:
    return _execute(coordinator.create_task, task)


@router.patch("/{task_id}", response_model=SimulationTask, summary="Update a delivery task")
def update_task(task_id: str, request: TaskUpdateRequest) -> SimulationTask:
    return _execute(
        coordinator.update_task,
        task_id,
        pickup_location=request.pickup_location,
        dropoff_location=request.dropoff_location,
        priority=request.priority,
    )


@router.delete("/{task_id}", response_model=TaskDeletionResponse, summary="Delete a delivery task")
def delete_task(
    task_id: str,
    simulation_id: str | None = Query(default=None, min_length=1, max_length=80),
) -> TaskDeletionResponse:
    tasks, simulation = _execute(coordinator.delete_task, task_id, simulation_id)
    return TaskDeletionResponse(task_id=task_id, tasks=tasks, simulation=simulation)
