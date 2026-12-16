import type { OptimizationComparison } from "./optimization";

export interface AnalyticsTimelinePoint {
  tick: number;
  elapsed_seconds: number;
  completed_tasks: number;
  distance_travelled: number;
  waiting_seconds: number;
}

export interface RobotAnalytics {
  robot_id: string;
  completed_tasks: number;
  distance_travelled: number;
  average_task_seconds: number | null;
  waiting_seconds: number;
  blocked_attempts: number;
  utilization: number;
  status: string;
  rank: number;
}

export interface AnalyticsEvent {
  tick: number;
  kind: string;
  robot_id: string | null;
  task_id: string | null;
  message: string;
}

export interface SimulationRunAnalytics {
  scenario_id: string;
  run_id: string;
  simulation_id: string;
  status: string;
  started_at: string;
  pathfinding_algorithm: string;
  allocation_algorithm: string;
  tick: number;
  speed_ms: number;
  robot_count: number;
  available_robots: number;
  busy_robots: number;
  completed_tasks: number;
  pending_tasks: number;
  active_tasks: number;
  failed_tasks: number;
  task_total: number;
  distance_travelled: number;
  average_task_completion_seconds: number | null;
  simulation_time_seconds: number;
  fleet_utilization: number;
  completion_rate: number;
  prevented_collisions: number;
  waiting_seconds: number;
  average_efficiency: number;
  robots: RobotAnalytics[];
  timeline: AnalyticsTimelinePoint[];
  events: AnalyticsEvent[];
}

export interface PathfindingComparisonRecord {
  scenario_id: string;
  recorded_at: string;
  warehouse: { rows: number; cols: number; blocked_cells: { row: number; col: number }[] };
  start: { row: number; col: number };
  goal: { row: number; col: number };
  input_fingerprint: string;
  results: {
    algorithm: "astar" | "bfs" | "dfs";
    success: boolean;
    path: { row: number; col: number }[];
    visited_count: number;
    expanded_count: number;
    path_length: number;
    execution_time_ms: number;
    message: string | null;
  }[];
}

export interface AllocationComparisonRecord {
  scenario_id: string;
  recorded_at: string;
  input_fingerprint: string;
  comparison: OptimizationComparison & { scenario_id: string };
}

export interface AnalyticsResponse {
  current_runs: SimulationRunAnalytics[];
  historical_runs: SimulationRunAnalytics[];
  pathfinding_comparisons: PathfindingComparisonRecord[];
  allocation_comparisons: AllocationComparisonRecord[];
}
