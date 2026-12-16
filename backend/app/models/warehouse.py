from enum import Enum
from pydantic import BaseModel, Field, model_validator


class CellType(str, Enum):
    """Logical grid cell classification independent of pixel coordinates."""

    EMPTY = "EMPTY"
    SHELF = "SHELF"
    OBSTACLE = "OBSTACLE"
    PICKUP = "PICKUP"
    DROPOFF = "DROPOFF"
    ROBOT = "ROBOT"


class RobotStatus(str, Enum):
    """Operational state of an autonomous warehouse robot."""

    AVAILABLE = "AVAILABLE"
    BUSY = "BUSY"
    CHARGING = "CHARGING"
    OFFLINE = "OFFLINE"


class GridCoordinate(BaseModel):
    """Zero-indexed (row, col) warehouse grid position."""

    row: int = Field(ge=0)
    col: int = Field(ge=0)


class WarehouseStationModel(BaseModel):
    """Pickup or drop-off station anchored to a warehouse grid cell."""

    id: str
    type: str = Field(pattern="^(PICKUP|DROPOFF)$")
    row: int = Field(ge=0)
    col: int = Field(ge=0)


class WarehouseRobotModel(BaseModel):
    """Stationary or active robot state within the warehouse grid."""

    id: str
    row: int = Field(ge=0)
    col: int = Field(ge=0)
    battery: int = Field(ge=0, le=100)
    status: RobotStatus
    current_task_id: str | None = None


class WarehouseGridState(BaseModel):
    """Validated cell grid shared by pathfinding and allocation APIs."""

    rows: int = Field(ge=4, le=50)
    cols: int = Field(ge=4, le=50)
    cells: list[list[CellType]]
    pickup_points: list[WarehouseStationModel] = Field(default_factory=list)
    dropoff_points: list[WarehouseStationModel] = Field(default_factory=list)
    robots: list[WarehouseRobotModel] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_grid_contents(self) -> "WarehouseGridState":
        if len(self.cells) != self.rows or any(len(row) != self.cols for row in self.cells):
            raise ValueError("Warehouse cells must match the declared rows and columns.")

        station_ids: set[tuple[str, str]] = set()
        station_cells: set[tuple[int, int]] = set()
        for collection_type, stations in (
            ("PICKUP", self.pickup_points),
            ("DROPOFF", self.dropoff_points),
        ):
            expected_type = CellType.PICKUP if collection_type == "PICKUP" else CellType.DROPOFF
            for station in stations:
                if station.type != collection_type:
                    raise ValueError(
                        f"Station {station.id} in {collection_type.lower()}_points must have type {collection_type}."
                    )
                if station.row >= self.rows or station.col >= self.cols:
                    raise ValueError(f"Station {station.id} is outside the warehouse grid.")
                if self.cells[station.row][station.col] != expected_type:
                    raise ValueError(
                        f"Station {station.id} must be on a {expected_type.value} cell."
                    )
                station_key = (collection_type, station.id)
                if station_key in station_ids:
                    raise ValueError(f"Duplicate station id {station.id} for type {collection_type}.")
                station_ids.add(station_key)
                cell_key = (station.row, station.col)
                if cell_key in station_cells:
                    raise ValueError("Only one station may occupy a warehouse cell.")
                station_cells.add(cell_key)

        robot_ids: set[str] = set()
        robot_cells: set[tuple[int, int]] = set()
        for robot in self.robots:
            if robot.row >= self.rows or robot.col >= self.cols:
                raise ValueError(f"Robot {robot.id} is outside the warehouse grid.")
            if self.cells[robot.row][robot.col] in (CellType.SHELF, CellType.OBSTACLE):
                raise ValueError(f"Robot {robot.id} is on a blocked cell.")
            if robot.id in robot_ids:
                raise ValueError(f"Duplicate robot id {robot.id}.")
            robot_ids.add(robot.id)
            cell_key = (robot.row, robot.col)
            if cell_key in robot_cells:
                raise ValueError("Two robots cannot share a warehouse cell.")
            robot_cells.add(cell_key)
        return self
