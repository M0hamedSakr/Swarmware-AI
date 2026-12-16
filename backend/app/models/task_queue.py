"""Request and response models for the shared warehouse task queue."""

from pydantic import BaseModel, Field, model_validator

from app.models.optimization import TaskPriority
from app.models.simulation import SimulationStateResponse, SimulationTask


class TaskQueueInitializationRequest(BaseModel):
    tasks: list[SimulationTask] = Field(default_factory=list, max_length=250)

    @model_validator(mode="after")
    def validate_unique_task_ids(self) -> "TaskQueueInitializationRequest":
        ids = [task.id for task in self.tasks]
        if len(ids) != len(set(ids)):
            raise ValueError("Task IDs must be unique in the task queue.")
        return self


class TaskQueueResponse(BaseModel):
    tasks: list[SimulationTask]


class TaskUpdateRequest(BaseModel):
    pickup_location: str = Field(min_length=1, max_length=80)
    dropoff_location: str = Field(min_length=1, max_length=80)
    priority: TaskPriority


class TaskDeletionResponse(BaseModel):
    task_id: str
    deleted: bool = True
    tasks: list[SimulationTask]
    simulation: SimulationStateResponse | None = None
