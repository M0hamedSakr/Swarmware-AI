/**
 * Interactive 2D HTML Canvas Warehouse Environment
 *
 * Modular grid data model, canvas renderer, editor tools, and statistics.
 * Grid editing and client-side path planning, task execution, and coordination.
 */

export { WarehouseCanvas } from "./WarehouseCanvas";
export { WarehouseControls } from "./WarehouseControls";
export { PathfindingPanel } from "./PathfindingPanel";
export {
  applyToolToCell,
  computeWarehouseStats,
  createDefaultWarehouse,
  createEmptyWarehouse,
  DEFAULT_WAREHOUSE_COLS,
  DEFAULT_WAREHOUSE_ROWS,
  getSelectedCellDetails,
  isWalkableCell,
  isWithinGrid,
  resizeWarehouseGrid,
} from "./WarehouseGrid";
export { WarehouseInfoPanel } from "./WarehouseInfoPanel";
export { WarehouseToolbar } from "./WarehouseToolbar";
export {
  benchmarkPathfinding,
  benchmarkTaskAllocation,
  findWarehousePath,
  getRobotPaths,
  stepSimulation,
} from "./simulationEngine";
export type {
  AllocationAlgorithm,
  AllocationBenchmarkResult,
  PathBenchmarkResult,
  PathAlgorithm,
  RobotPath,
  SimulationMetrics,
  SimulationStepResult,
} from "./simulationEngine";
export type {
  CanvasViewport,
  SelectedCellDetails,
  SearchVisualizationOverlay,
  WarehouseCellType,
  WarehouseCoord,
  WarehouseEditorTool,
  WarehouseGridData,
  WarehouseRobot,
  WarehouseRobotStatus,
  WarehouseStation,
  WarehouseStats,
  WarehouseValidationResult,
} from "./warehouseTypes";
