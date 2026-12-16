import type {
  ApiErrorInfo,
  AnalyticsResponse,
  CreateTaskInput,
  HealthResponse,
  PathfindingAlgorithm,
  PathfindingRequest,
  PathfindingResponse,
  OptimizationAlgorithm,
  OptimizationComparison,
  OptimizationParameters,
  OptimizationRequest,
  OptimizationResult,
  SimulationSnapshot,
  SimulationStartRequest,
  PathfindingComparisonRecord,
  TaskPriority,
} from "../types";
import type { WarehouseGridData } from "../simulation";
import type { WarehouseTask } from "../types";

const RAW_API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000").trim();
const RAW_API_PREFIX = (import.meta.env.VITE_API_PREFIX ?? "/api/v1").trim();

const normalizedBaseUrl = RAW_API_BASE_URL.replace(/\/+$/, "");
const normalizedPrefix = RAW_API_PREFIX.startsWith("/")
  ? RAW_API_PREFIX.replace(/\/+$/, "")
  : `/${RAW_API_PREFIX.replace(/\/+$/, "")}`;

export const API_CONFIG = {
  baseUrl: normalizedBaseUrl,
  prefix: normalizedPrefix,
  healthEndpoint: `${normalizedBaseUrl}${normalizedPrefix}/health`,
  pathfindingEndpoint: `${normalizedBaseUrl}${normalizedPrefix}/pathfinding/find`,
  analyticsEndpoint: `${normalizedBaseUrl}${normalizedPrefix}/analytics`,
  pathfindingCompareEndpoint: `${normalizedBaseUrl}${normalizedPrefix}/analytics/pathfinding/compare`,
  analyticsCsvEndpoint: `${normalizedBaseUrl}${normalizedPrefix}/analytics/export.csv`,
  optimizationEndpoints: {
    ga: `${normalizedBaseUrl}${normalizedPrefix}/optimization/ga`,
    pso: `${normalizedBaseUrl}${normalizedPrefix}/optimization/pso`,
    compare: `${normalizedBaseUrl}${normalizedPrefix}/optimization/compare`,
  },
  simulationEndpoints: {
    start: `${normalizedBaseUrl}${normalizedPrefix}/simulation/start`,
    pause: `${normalizedBaseUrl}${normalizedPrefix}/simulation/pause`,
    resume: `${normalizedBaseUrl}${normalizedPrefix}/simulation/resume`,
    step: `${normalizedBaseUrl}${normalizedPrefix}/simulation/step`,
    reset: `${normalizedBaseUrl}${normalizedPrefix}/simulation/reset`,
    state: `${normalizedBaseUrl}${normalizedPrefix}/simulation/state`,
  },
  taskEndpoints: {
    initialize: `${normalizedBaseUrl}${normalizedPrefix}/tasks/initialize`,
    collection: `${normalizedBaseUrl}${normalizedPrefix}/tasks`,
  },
} as const;

interface ApiTask {
  id: string;
  pickup_location: string;
  dropoff_location: string;
  priority: TaskPriority;
  status: WarehouseTask["status"];
  assigned_robot_id: string | null;
  created_at: string;
}

interface TaskQueueInitializationResponse {
  tasks: ApiTask[];
}

interface TaskDeletionApiResponse {
  task_id: string;
  deleted: boolean;
  tasks: ApiTask[];
  simulation: SimulationSnapshot | null;
}

function fromApiTask(task: ApiTask): WarehouseTask {
  return {
    id: task.id,
    pickupLocation: task.pickup_location,
    dropOffLocation: task.dropoff_location,
    priority: task.priority,
    status: task.status,
    assignedRobotId: task.assigned_robot_id,
    createdAt: task.created_at,
  };
}

function toApiTask(task: WarehouseTask): ApiTask {
  return {
    id: task.id,
    pickup_location: task.pickupLocation,
    dropoff_location: task.dropOffLocation,
    priority: task.priority,
    status: task.status,
    assigned_robot_id: task.assignedRobotId,
    created_at: task.createdAt,
  };
}

export class ApiClientError extends Error {
  readonly statusCode?: number;
  readonly endpoint: string;

  constructor({ message, statusCode, endpoint }: ApiErrorInfo) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.endpoint = endpoint;
  }
}

function readErrorDetail(detail: unknown): string | null {
  if (typeof detail === "string" && detail.trim()) return detail;
  if (!Array.isArray(detail)) return null;
  const messages = detail.flatMap((item) => {
    if (typeof item !== "object" || item === null || !("msg" in item)) return [];
    const message = (item as { msg?: unknown }).msg;
    return typeof message === "string" && message.trim() ? [message] : [];
  });
  return messages.length ? messages.join(" ") : null;
}

async function requestJson<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {},
): Promise<T> {
  const { timeoutMs = 5000, signal: externalSignal, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const handleExternalAbort = () => controller.abort();
  externalSignal?.addEventListener("abort", handleExternalAbort, { once: true });

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...fetchOptions.headers,
      },
    });

    if (!response.ok) {
      let detail = `HTTP ${response.status} ${response.statusText}`.trim();
      try {
        const body = (await response.json()) as { detail?: unknown };
        detail = readErrorDetail(body.detail) ?? detail;
      } catch {
        // Keep HTTP status message when error body is not JSON.
      }

      throw new ApiClientError({
        message: detail,
        statusCode: response.status,
        endpoint: url,
      });
    }

    return (await response.json()) as T;
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      if (externalSignal?.aborted) {
        throw error;
      }
      throw new ApiClientError({
        message: `Request timed out after ${timeoutMs}ms while contacting backend.`,
        endpoint: url,
      });
    }

    const fallbackMessage =
      error instanceof Error
        ? `Unable to reach backend (${error.message}). Ensure FastAPI is running.`
        : "Unable to reach backend. Ensure FastAPI is running.";

    throw new ApiClientError({
      message: fallbackMessage,
      endpoint: url,
    });
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", handleExternalAbort);
  }
}

export async function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>(API_CONFIG.healthEndpoint, {
    method: "GET",
    signal,
  });
}

export function createPathfindingRequest(
  grid: WarehouseGridData,
  start: { row: number; col: number },
  goal: { row: number; col: number },
  algorithm: PathfindingAlgorithm,
): PathfindingRequest {
  return {
    algorithm,
    warehouse: {
      rows: grid.rows,
      cols: grid.cols,
      blocked_cells: grid.cells.flatMap((row, rowIndex) =>
        row.flatMap((cell, colIndex) =>
          cell === "SHELF" || cell === "OBSTACLE"
            ? [{ row: rowIndex, col: colIndex }]
            : [],
        ),
      ),
    },
    start,
    goal,
  };
}

export async function findPath(
  request: PathfindingRequest,
  signal?: AbortSignal,
): Promise<PathfindingResponse> {
  return requestJson<PathfindingResponse>(API_CONFIG.pathfindingEndpoint, {
    method: "POST",
    signal,
    timeoutMs: 15000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export function createOptimizationRequest(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
  parameters: OptimizationParameters,
): OptimizationRequest {
  const request = {
    warehouse: {
      rows: grid.rows,
      cols: grid.cols,
      cells: grid.cells,
      pickup_points: grid.pickupPoints.map((point) => ({ ...point, type: "PICKUP" as const })),
      dropoff_points: grid.dropoffPoints.map((point) => ({ ...point, type: "DROPOFF" as const })),
      robots: grid.robots.map((robot) => ({
        id: robot.id,
        row: robot.row,
        col: robot.col,
        battery: robot.battery,
        status: robot.status,
        current_task_id: robot.currentTaskId,
      })),
    },
    tasks: tasks.map((task) => ({
      id: task.id,
      pickup_location: task.pickupLocation,
      dropoff_location: task.dropOffLocation,
      priority: task.priority,
      status: task.status,
      assigned_robot_id: task.assignedRobotId,
    })),
    parameters,
  };
  return { ...request, scenario_id: createScenarioId(request.warehouse, request.tasks) };
}

export function createScenarioId(warehouse: OptimizationRequest["warehouse"], tasks: OptimizationRequest["tasks"]): string {
  const input = JSON.stringify({ warehouse, tasks });
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `scenario-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function getScenarioId(grid: WarehouseGridData, tasks: WarehouseTask[]): string {
  const input = createOptimizationRequest(grid, tasks, {
    population_size: 4,
    generations: 1,
    iterations: 1,
    mutation_rate: 0.12,
    inertia_weight: 0.72,
    cognitive_weight: 1.49,
    social_weight: 1.49,
    seed: 7,
  });
  return input.scenario_id ?? "scenario-unavailable";
}

export async function runOptimization(
  algorithm: OptimizationAlgorithm,
  request: OptimizationRequest,
  signal?: AbortSignal,
): Promise<OptimizationResult> {
  return requestJson<OptimizationResult>(API_CONFIG.optimizationEndpoints[algorithm], {
    method: "POST",
    signal,
    timeoutMs: 60000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export async function compareOptimizers(
  request: OptimizationRequest,
  signal?: AbortSignal,
): Promise<OptimizationComparison> {
  return requestJson<OptimizationComparison>(API_CONFIG.optimizationEndpoints.compare, {
    method: "POST",
    signal,
    timeoutMs: 60000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export function createSimulationStartRequest(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
  pathAlgorithm: "ASTAR" | "BFS" | "DFS",
  allocationAlgorithm: "NEAREST" | "GA" | "PSO",
  speedMs: number,
): SimulationStartRequest {
  const optimization = createOptimizationRequest(grid, tasks, {
    population_size: 24,
    generations: 24,
    iterations: 24,
    mutation_rate: 0.12,
    inertia_weight: 0.72,
    cognitive_weight: 1.49,
    social_weight: 1.49,
    seed: 7,
  });
  return {
    scenario_id: optimization.scenario_id ?? createScenarioId(optimization.warehouse, optimization.tasks),
    warehouse: optimization.warehouse,
    tasks: optimization.tasks.map((task, index) => ({
      ...task,
      created_at: tasks[index]?.createdAt ?? "",
    })),
    pathfinding_algorithm: pathAlgorithm.toLowerCase() as "astar" | "bfs" | "dfs",
    allocation_algorithm: allocationAlgorithm,
    optimizer_parameters: optimization.parameters,
    speed_ms: speedMs,
  };
}

export async function startSimulation(
  request: SimulationStartRequest,
): Promise<SimulationSnapshot> {
  return requestJson<SimulationSnapshot>(API_CONFIG.simulationEndpoints.start, {
    method: "POST",
    timeoutMs: 60000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
}

export async function controlSimulation(
  action: "pause" | "resume" | "step" | "reset",
  simulationId: string,
): Promise<SimulationSnapshot> {
  return requestJson<SimulationSnapshot>(API_CONFIG.simulationEndpoints[action], {
    method: "POST",
    timeoutMs: 60000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ simulation_id: simulationId }),
  });
}

export async function fetchSimulationState(
  simulationId?: string,
): Promise<SimulationSnapshot> {
  const query = simulationId ? `?simulation_id=${encodeURIComponent(simulationId)}` : "";
  return requestJson<SimulationSnapshot>(`${API_CONFIG.simulationEndpoints.state}${query}`, {
    method: "GET",
    timeoutMs: 15000,
  });
}

export async function initializeTaskQueue(
  initialTasks: WarehouseTask[],
): Promise<WarehouseTask[]> {
  const response = await requestJson<TaskQueueInitializationResponse>(API_CONFIG.taskEndpoints.initialize, {
    method: "POST",
    timeoutMs: 15000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tasks: initialTasks.map(toApiTask) }),
  });
  return response.tasks.map(fromApiTask);
}

export async function createWarehouseTask(task: WarehouseTask): Promise<WarehouseTask> {
  const response = await requestJson<ApiTask>(API_CONFIG.taskEndpoints.collection, {
    method: "POST",
    timeoutMs: 15000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toApiTask(task)),
  });
  return fromApiTask(response);
}

export async function updateWarehouseTask(
  taskId: string,
  input: CreateTaskInput,
): Promise<WarehouseTask> {
  const response = await requestJson<ApiTask>(`${API_CONFIG.taskEndpoints.collection}/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    timeoutMs: 15000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pickup_location: input.pickupLocation,
      dropoff_location: input.dropOffLocation,
      priority: input.priority,
    }),
  });
  return fromApiTask(response);
}

export async function deleteWarehouseTask(
  taskId: string,
  simulationId?: string,
): Promise<{ tasks: WarehouseTask[]; simulation: SimulationSnapshot | null }> {
  const query = simulationId ? `?simulation_id=${encodeURIComponent(simulationId)}` : "";
  const response = await requestJson<TaskDeletionApiResponse>(
    `${API_CONFIG.taskEndpoints.collection}/${encodeURIComponent(taskId)}${query}`,
    { method: "DELETE", timeoutMs: 15000 },
  );
  return {
    tasks: response.tasks.map(fromApiTask),
    simulation: response.simulation,
  };
}

export async function fetchAnalytics(signal?: AbortSignal): Promise<AnalyticsResponse> {
  return requestJson<AnalyticsResponse>(API_CONFIG.analyticsEndpoint, { method: "GET", signal, timeoutMs: 15000 });
}

export async function comparePathfinding(
  grid: WarehouseGridData,
  start: { row: number; col: number },
  goal: { row: number; col: number },
  scenarioId: string,
  signal?: AbortSignal,
): Promise<PathfindingComparisonRecord> {
  const request = createPathfindingRequest(grid, start, goal, "astar");
  return requestJson<PathfindingComparisonRecord>(API_CONFIG.pathfindingCompareEndpoint, {
    method: "POST",
    signal,
    timeoutMs: 30000,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenario_id: scenarioId, warehouse: request.warehouse, start, goal }),
  });
}

export async function downloadAnalyticsCsv(): Promise<Blob> {
  const response = await fetch(API_CONFIG.analyticsCsvEndpoint, { headers: { Accept: "text/csv" } });
  if (!response.ok) {
    throw new ApiClientError({
      message: `Analytics CSV export failed (HTTP ${response.status}).`,
      statusCode: response.status,
      endpoint: API_CONFIG.analyticsCsvEndpoint,
    });
  }
  return response.blob();
}
