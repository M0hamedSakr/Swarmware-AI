import type { OptimizationParameters, OptimizationRequest, OptimizationTaskInput } from "./optimization";
import type { SimulationRunAnalytics } from "./analytics";

export type SimulationStatus = "RUNNING" | "PAUSED" | "STALLED" | "COMPLETED";
export type RobotExecutionPhase =
  | "Available"
  | "Assigned"
  | "MovingToPickup"
  | "PickingUp"
  | "MovingToDropoff"
  | "Delivering"
  | "Waiting"
  | "Blocked"
  | "Offline";

export interface SimulationStartRequest {
  scenario_id: string;
  warehouse: OptimizationRequest["warehouse"];
  tasks: (OptimizationTaskInput & { created_at: string })[];
  pathfinding_algorithm: "astar" | "bfs" | "dfs";
  allocation_algorithm: "NEAREST" | "GA" | "PSO";
  optimizer_parameters: OptimizationParameters;
  speed_ms: number;
}

export interface SimulationRobotState {
  robot_id: string;
  state: RobotExecutionPhase;
  carrying_task_id: string | null;
  resume_state: RobotExecutionPhase | null;
  waiting_ticks: number;
  planned_path: { row: number; col: number }[];
  delivered_count: number;
  distance_travelled: number;
}

export interface SimulationTaskState extends OptimizationTaskInput {
  created_at: string;
}

export interface SimulationSnapshot {
  simulation_id: string;
  status: SimulationStatus;
  tick: number;
  warehouse: SimulationStartRequest["warehouse"];
  tasks: SimulationTaskState[];
  robots: SimulationRobotState[];
  reserved_cells: { row: number; col: number }[];
  events: string[];
  event_log: string[];
  distance_travelled: number;
  collision_holds: number;
  path_searches: number;
  completed_task_count: number;
  pathfinding_algorithm: "astar" | "bfs" | "dfs";
  allocation_algorithm: "NEAREST" | "GA" | "PSO";
  speed_ms: number;
  scenario_id: string;
  run_id: string;
  analytics: SimulationRunAnalytics;
}
