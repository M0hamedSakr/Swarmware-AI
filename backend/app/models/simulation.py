"""Request and response schemas for synchronized warehouse simulation."""

from enum import Enum
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.optimization import OptimizationTask, OptimizerParameters
from app.models.pathfinding import GridCoordinate, PathfindingAlgorithm
from app.models.warehouse import WarehouseGridState
from app.models.analytics import AnalyticsEvent, AnalyticsTimelinePoint, RobotAnalytics, SimulationRunAnalytics


class SimulationStatus(str, Enum):
    RUNNING = "RUNNING"
    PAUSED = "PAUSED"
    STALLED = "STALLED"
    COMPLETED = "COMPLETED"


class RobotExecutionPhase(str, Enum):
    AVAILABLE = "Available"
    ASSIGNED = "Assigned"
    MOVING_TO_PICKUP = "MovingToPickup"
    PICKING_UP = "PickingUp"
    MOVING_TO_DROPOFF = "MovingToDropoff"
    DELIVERING = "Delivering"
    WAITING = "Waiting"
    BLOCKED = "Blocked"
    OFFLINE = "Offline"


class SimulationTask(OptimizationTask):
    created_at: str = ""


class SimulationStartRequest(BaseModel):
    warehouse: WarehouseGridState
    tasks: list[SimulationTask] = Field(default_factory=list, max_length=250)
    pathfinding_algorithm: PathfindingAlgorithm = PathfindingAlgorithm.ASTAR
    allocation_algorithm: Literal["NEAREST", "GA", "PSO"] = "GA"
    optimizer_parameters: OptimizerParameters = Field(default_factory=OptimizerParameters)
    speed_ms: int = Field(default=500, ge=100, le=3000)
    scenario_id: str | None = Field(default=None, min_length=1, max_length=120)

    @model_validator(mode="after")
    def validate_task_references(self) -> "SimulationStartRequest":
        # Reuse Phase 05 task ID and station-reference validation.
        from app.models.optimization import OptimizationRequest

        OptimizationRequest.model_validate({
            "warehouse": self.warehouse,
            "tasks": [task.model_dump(exclude={"created_at"}) for task in self.tasks],
            "parameters": self.optimizer_parameters,
        })
        return self


class SimulationCommandRequest(BaseModel):
    simulation_id: str = Field(min_length=1, max_length=80)


class RobotExecutionState(BaseModel):
    robot_id: str
    state: RobotExecutionPhase
    carrying_task_id: str | None = None
    resume_state: RobotExecutionPhase | None = None
    waiting_ticks: int = 0
    planned_path: list[GridCoordinate] = Field(default_factory=list)
    delivered_count: int = 0
    distance_travelled: int = 0


class SimulationStateResponse(BaseModel):
    simulation_id: str
    status: SimulationStatus
    tick: int
    warehouse: WarehouseGridState
    tasks: list[SimulationTask]
    robots: list[RobotExecutionState]
    reserved_cells: list[GridCoordinate]
    events: list[str]
    event_log: list[str]
    distance_travelled: int
    collision_holds: int
    path_searches: int
    completed_task_count: int
    pathfinding_algorithm: PathfindingAlgorithm
    allocation_algorithm: Literal["NEAREST", "GA", "PSO"]
    speed_ms: int
    scenario_id: str
    run_id: str
    analytics: SimulationRunAnalytics
