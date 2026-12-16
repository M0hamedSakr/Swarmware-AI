"""Schemas for task-allocation optimization requests and results."""

from enum import Enum

from pydantic import BaseModel, Field, model_validator

from .warehouse import WarehouseGridState


class OptimizationAlgorithm(str, Enum):
    GA = "ga"
    PSO = "pso"


class TaskPriority(str, Enum):
    LOW = "Low"
    MEDIUM = "Medium"
    HIGH = "High"
    CRITICAL = "Critical"


class TaskStatus(str, Enum):
    PENDING = "Pending"
    ASSIGNED = "Assigned"
    IN_PROGRESS = "In Progress"
    COMPLETED = "Completed"
    FAILED = "Failed"


class OptimizationTask(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    pickup_location: str = Field(min_length=1, max_length=80)
    dropoff_location: str = Field(min_length=1, max_length=80)
    priority: TaskPriority = TaskPriority.MEDIUM
    status: TaskStatus = TaskStatus.PENDING
    assigned_robot_id: str | None = None


class OptimizerParameters(BaseModel):
    population_size: int = Field(default=36, ge=4, le=120)
    generations: int = Field(default=60, ge=1, le=300)
    iterations: int = Field(default=60, ge=1, le=300)
    mutation_rate: float = Field(default=0.12, ge=0.0, le=1.0)
    inertia_weight: float = Field(default=0.72, ge=0.0, le=1.5)
    cognitive_weight: float = Field(default=1.49, ge=0.0, le=3.0)
    social_weight: float = Field(default=1.49, ge=0.0, le=3.0)
    seed: int | None = Field(default=None, ge=0, le=4_294_967_295)


class OptimizationRequest(BaseModel):
    warehouse: WarehouseGridState
    tasks: list[OptimizationTask] = Field(default_factory=list, max_length=250)
    parameters: OptimizerParameters = Field(default_factory=OptimizerParameters)
    scenario_id: str | None = Field(default=None, min_length=1, max_length=120)

    @model_validator(mode="after")
    def validate_tasks(self) -> "OptimizationRequest":
        task_ids: set[str] = set()
        pickup_ids = {station.id for station in self.warehouse.pickup_points}
        dropoff_ids = {station.id for station in self.warehouse.dropoff_points}
        for task in self.tasks:
            if task.id in task_ids:
                raise ValueError(f"Duplicate task id {task.id}.")
            task_ids.add(task.id)
            if task.pickup_location not in pickup_ids:
                raise ValueError(
                    f"Task {task.id} references unknown pickup point {task.pickup_location}."
                )
            if task.dropoff_location not in dropoff_ids:
                raise ValueError(
                    f"Task {task.id} references unknown drop-off point {task.dropoff_location}."
                )
        return self


class TaskAssignment(BaseModel):
    robot_id: str
    task_id: str
    estimated_distance: int
    completion_cost: float
    priority: TaskPriority
    status: str = "Recommended"


class RobotWorkload(BaseModel):
    robot_id: str
    status: str
    task_count: int
    estimated_distance: int


class OptimizationResult(BaseModel):
    algorithm: OptimizationAlgorithm
    assignments: list[TaskAssignment]
    best_fitness: float
    fitness_history: list[float]
    generations: int = 0
    iterations: int = 0
    execution_time_ms: float
    path_preprocessing_time_ms: float
    total_estimated_distance: int
    total_completion_cost: float
    successful_assignments: int
    pending_task_count: int
    unassigned_task_ids: list[str]
    unreachable_task_ids: list[str]
    workload_distribution: list[RobotWorkload]
    workload_balance_std_dev: float
    cost_weights: dict[str, float]


class OptimizationComparison(BaseModel):
    ga: OptimizationResult
    pso: OptimizationResult
    winner: str
    explanation: str
    scenario_id: str = ""
