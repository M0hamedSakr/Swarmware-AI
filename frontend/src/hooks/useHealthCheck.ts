import { useCallback, useEffect, useRef, useState } from "react";
import { API_CONFIG, ApiClientError, fetchBackendHealth } from "../services/api";
import type { ApiErrorInfo, ConnectionStatus, HealthResponse } from "../types";

export interface UseHealthCheckResult {
  status: ConnectionStatus;
  data: HealthResponse | null;
  error: ApiErrorInfo | null;
  lastCheckedAt: Date | null;
  endpoint: string;
  refresh: () => void;
}

function normalizeError(err: unknown): ApiErrorInfo {
  if (err instanceof ApiClientError) {
    return {
      message: err.message,
      statusCode: err.statusCode,
      endpoint: err.endpoint,
    };
  }
  return {
    message: err instanceof Error ? err.message : "Unexpected health check failure.",
    endpoint: API_CONFIG.healthEndpoint,
  };
}

export function useHealthCheck(): UseHealthCheckResult {
  const [status, setStatus] = useState<ConnectionStatus>("checking");
  const [data, setData] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<ApiErrorInfo | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;

    fetchBackendHealth(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setError(null);
        setStatus("connected");
        setLastCheckedAt(new Date());
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(normalizeError(err));
        setData(null);
        setStatus("error");
        setLastCheckedAt(new Date());
      });

    return () => {
      controller.abort();
    };
  }, []);

  const refresh = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("checking");
    setError(null);

    fetchBackendHealth(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setError(null);
        setStatus("connected");
        setLastCheckedAt(new Date());
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(normalizeError(err));
        setData(null);
        setStatus("error");
        setLastCheckedAt(new Date());
      });
  }, []);

  return {
    status,
    data,
    error,
    lastCheckedAt,
    endpoint: API_CONFIG.healthEndpoint,
    refresh,
  };
}
