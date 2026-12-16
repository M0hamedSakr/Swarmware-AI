import type { TaskPriority, TaskStatus } from "./task";

export type OptimizationAlgorithm = "ga" | "pso";

export interface OptimizationParameters {
  population_size: number;
  generations: number;
  iterations: number;
  mutation_rate: number;
  inertia_weight: number;
  cognitive_weight: number;
  social_weight: number;
  seed: number | null;
}

export interface OptimizationTaskInput {
  id: string;
  pickup_location: string;
  dropoff_location: string;
  priority: TaskPriority;
  status: TaskStatus;
  assigned_robot_id: string | null;
}

export interface OptimizationRequest {
  scenario_id?: string;
  warehouse: {
    rows: number;
    cols: number;
    cells: string[][];
    pickup_points: { id: string; type: "PICKUP"; row: number; col: number }[];
    dropoff_points: { id: string; type: "DROPOFF"; row: number; col: number }[];
    robots: {
      id: string;
      row: number;
      col: number;
      battery: number;
      status: string;
      current_task_id: string | null;
    }[];
  };
  tasks: OptimizationTaskInput[];
  parameters: OptimizationParameters;
}

export interface OptimizationAssignment {
  robot_id: string;
  task_id: string;
  estimated_distance: number;
  completion_cost: number;
  priority: TaskPriority;
  status: string;
}

export interface RobotWorkload {
  robot_id: string;
  status: string;
  task_count: number;
  estimated_distance: number;
}

export interface OptimizationResult {
  algorithm: OptimizationAlgorithm;
  assignments: OptimizationAssignment[];
  best_fitness: number;
  fitness_history: number[];
  generations: number;
  iterations: number;
  execution_time_ms: number;
  path_preprocessing_time_ms: number;
  total_estimated_distance: number;
  total_completion_cost: number;
  successful_assignments: number;
  pending_task_count: number;
  unassigned_task_ids: string[];
  unreachable_task_ids: string[];
  workload_distribution: RobotWorkload[];
  workload_balance_std_dev: number;
  cost_weights: Record<string, number>;
}

export interface OptimizationComparison {
  ga: OptimizationResult;
  pso: OptimizationResult;
  winner: "ga" | "pso" | "tie";
  explanation: string;
}
