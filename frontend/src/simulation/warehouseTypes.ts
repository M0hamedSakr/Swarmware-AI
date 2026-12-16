export type WarehouseCellType =
  | "EMPTY"
  | "SHELF"
  | "OBSTACLE"
  | "PICKUP"
  | "DROPOFF"
  | "ROBOT";

export type WarehouseRobotStatus =
  | "AVAILABLE"
  | "BUSY"
  | "CHARGING"
  | "OFFLINE";

export interface WarehouseCoord {
  row: number;
  col: number;
}

export interface SearchVisualizationOverlay {
  start: WarehouseCoord;
  goal: WarehouseCoord;
  visited: WarehouseCoord[];
  expanded: WarehouseCoord[];
  path: WarehouseCoord[];
  showPath: boolean;
}

export interface WarehouseStation {
  id: string;
  type: "PICKUP" | "DROPOFF";
  row: number;
  col: number;
}

export interface WarehouseRobot {
  id: string;
  row: number;
  col: number;
  battery: number;
  status: WarehouseRobotStatus;
  currentTaskId: string | null;
  motionState?: string;
  carryingTaskId?: string | null;
  plannedPath?: WarehouseCoord[];
  waitingTicks?: number;
  deliveredCount?: number;
  distanceTravelled?: number;
}

export interface WarehouseGridData {
  rows: number;
  cols: number;
  cells: WarehouseCellType[][];
  pickupPoints: WarehouseStation[];
  dropoffPoints: WarehouseStation[];
  robots: WarehouseRobot[];
  reservedCells?: WarehouseCoord[];
}

export type WarehouseEditorTool =
  | "SELECT"
  | "ADD_SHELF"
  | "ADD_OBSTACLE"
  | "ADD_PICKUP"
  | "ADD_DROPOFF"
  | "ADD_ROBOT"
  | "ERASE";

export interface WarehouseStats {
  rows: number;
  cols: number;
  totalCells: number;
  walkableCells: number;
  blockedCells: number;
  shelfCount: number;
  obstacleCount: number;
  robotCount: number;
  pickupCount: number;
  dropoffCount: number;
}

export interface WarehouseValidationResult {
  ok: boolean;
  error?: string;
}

export interface CanvasViewport {
  zoom: number;
  panX: number;
  panY: number;
}

export interface SelectedCellDetails {
  row: number;
  col: number;
  cellType: WarehouseCellType;
  walkable: boolean;
  station: WarehouseStation | null;
  robot: WarehouseRobot | null;
}
