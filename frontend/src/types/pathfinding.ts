export type PathfindingAlgorithm = "astar" | "bfs" | "dfs";

export interface PathfindingCoordinate {
  row: number;
  col: number;
}

export interface PathfindingRequest {
  algorithm: PathfindingAlgorithm;
  warehouse: {
    rows: number;
    cols: number;
    blocked_cells: PathfindingCoordinate[];
  };
  start: PathfindingCoordinate;
  goal: PathfindingCoordinate;
}

export interface PathfindingEvent {
  kind: "visited" | "expanded";
  cell: PathfindingCoordinate;
}

export interface PathfindingResponse {
  algorithm: PathfindingAlgorithm;
  success: boolean;
  path: PathfindingCoordinate[];
  visited_nodes: PathfindingCoordinate[];
  expanded_nodes: PathfindingCoordinate[];
  visited_count: number;
  expanded_count: number;
  path_length: number;
  execution_time_ms: number;
  events: PathfindingEvent[];
  message: string | null;
}
