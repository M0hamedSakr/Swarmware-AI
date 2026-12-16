export type ConnectionStatus = "idle" | "checking" | "connected" | "error";

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export interface ApiErrorInfo {
  message: string;
  statusCode?: number;
  endpoint: string;
}
