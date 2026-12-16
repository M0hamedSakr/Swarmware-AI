export type AlgorithmCategory = "Pathfinding" | "Swarm Optimization";

export type AlgorithmImplementationStatus = "Planned" | "Implemented";

export interface AlgorithmInfo {
  id: string;
  name: string;
  category: AlgorithmCategory;
  description: string;
  status: AlgorithmImplementationStatus;
}
