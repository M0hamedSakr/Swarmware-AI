"""Measured run analytics and comparable algorithm benchmark records."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

from app.models.pathfinding import (
    GridCoordinate,
    PathfindingAlgorithm,
    PathfindingResponse,
    PathfindingWarehouse,
)
from app.models.optimization import OptimizationComparison


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class AnalyticsTimelinePoint(BaseModel):
    tick: int
    elapsed_seconds: float
    completed_tasks: int
    distance_travelled: int
    waiting_seconds: float


class RobotAnalytics(BaseModel):
    robot_id: str
    completed_tasks: int
    distance_travelled: int
    average_task_seconds: float | None = None
    waiting_seconds: float
    blocked_attempts: int
    utilization: float
    status: str
    rank: int


class AnalyticsEvent(BaseModel):
    tick: int
    kind: Literal[
        "movement", "assignment", "pickup", "delivery", "waiting", "blocked",
        "path_recalculation", "completion", "simulation", "other",
    ]
    robot_id: str | None = None
    task_id: str | None = None
    message: str


class SimulationRunAnalytics(BaseModel):
    scenario_id: str
    run_id: str
    simulation_id: str
    status: str
    started_at: datetime
    pathfinding_algorithm: str
    allocation_algorithm: str
    tick: int
    speed_ms: int
    robot_count: int
    available_robots: int
    busy_robots: int
    completed_tasks: int
    pending_tasks: int
    active_tasks: int
    failed_tasks: int
    task_total: int
    distance_travelled: int
    average_task_completion_seconds: float | None = None
    simulation_time_seconds: float
    fleet_utilization: float
    completion_rate: float
    prevented_collisions: int
    waiting_seconds: float
    average_efficiency: float
    robots: list[RobotAnalytics] = Field(default_factory=list)
    timeline: list[AnalyticsTimelinePoint] = Field(default_factory=list)
    events: list[AnalyticsEvent] = Field(default_factory=list)


class PathfindingComparisonRequest(BaseModel):
    scenario_id: str = Field(min_length=1, max_length=120)
    warehouse: PathfindingWarehouse
    start: GridCoordinate
    goal: GridCoordinate


class PathfindingComparisonRecord(BaseModel):
    scenario_id: str
    recorded_at: datetime = Field(default_factory=utc_now)
    warehouse: PathfindingWarehouse
    start: GridCoordinate
    goal: GridCoordinate
    input_fingerprint: str
    results: list[PathfindingResponse]


class AllocationComparisonRecord(BaseModel):
    scenario_id: str
    recorded_at: datetime = Field(default_factory=utc_now)
    input_fingerprint: str
    comparison: OptimizationComparison


class AnalyticsResponse(BaseModel):
    current_runs: list[SimulationRunAnalytics] = Field(default_factory=list)
    historical_runs: list[SimulationRunAnalytics] = Field(default_factory=list)
    pathfinding_comparisons: list[PathfindingComparisonRecord] = Field(default_factory=list)
    allocation_comparisons: list[AllocationComparisonRecord] = Field(default_factory=list)
