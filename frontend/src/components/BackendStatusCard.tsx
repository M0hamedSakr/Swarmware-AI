import { RefreshCw } from "lucide-react";
import type { UseHealthCheckResult } from "../hooks/useHealthCheck";
import {
  LoadingState,
  NotificationBanner,
  SecondaryButton,
  SectionHeader,
  StatusBadge,
} from "./ui";

interface BackendStatusCardProps {
  health: UseHealthCheckResult;
}

const STATUS_BADGE_MAP = {
  idle: {
    label: "Initialized",
    tone: "neutral" as const,
    pulse: false,
  },
  checking: {
    label: "Checking API...",
    tone: "cyan" as const,
    pulse: true,
  },
  connected: {
    label: "Backend Online",
    tone: "success" as const,
    pulse: false,
  },
  error: {
    label: "Backend Unreachable",
    tone: "error" as const,
    pulse: false,
  },
} as const;

export function BackendStatusCard({ health }: BackendStatusCardProps) {
  const { status, data, error, lastCheckedAt, endpoint, refresh } = health;
  const badge = STATUS_BADGE_MAP[status];

  return (
    <section
      aria-label="Backend Health Status"
      className="rounded-xl border border-border-subtle bg-surface-white p-6 shadow-[var(--sw-shadow-sm)]"
    >
      <SectionHeader
        eyebrow="API Connectivity"
        title="FastAPI Health Check"
        actions={
          <div className="flex items-center gap-2.5">
            <StatusBadge
              label={badge.label}
              tone={badge.tone}
              pulseDot={badge.pulse}
              className="px-3 py-1 text-xs"
            />
            <SecondaryButton
              onClick={refresh}
              disabled={status === "checking"}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  status === "checking" ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              {status === "checking" ? "Checking..." : "Re-check"}
            </SecondaryButton>
          </div>
        }
      />

      <div className="mt-4 space-y-4">
        <div className="flex flex-col gap-1 rounded-lg border border-border-subtle bg-surface-gray px-4 py-3 text-xs">
          <span className="font-medium text-text-secondary">
            Target Endpoint
          </span>
          <code className="font-mono font-semibold text-[#167C8B] break-all">
            {endpoint}
          </code>
        </div>

        {status === "checking" && !data && (
          <LoadingState label="Contacting FastAPI backend service..." />
        )}

        {status === "connected" && data && (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
              <dt className="text-xs text-text-secondary">Service</dt>
              <dd className="mt-1 text-sm font-semibold text-text-main">
                {data.service}
              </dd>
            </div>
            <div className="rounded-lg border border-status-success/25 bg-status-success-soft p-3">
              <dt className="text-xs text-text-secondary">Status</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-status-success">
                {data.status}
              </dd>
            </div>
            <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
              <dt className="text-xs text-text-secondary">Version</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-text-main">
                {data.version}
              </dd>
            </div>
            <div className="rounded-lg border border-soft-cyan-border bg-soft-cyan p-3">
              <dt className="text-xs text-text-secondary">Environment</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-[#167C8B]">
                {data.environment}
              </dd>
            </div>
          </dl>
        )}

        {status === "error" && error && (
          <NotificationBanner
            tone="error"
            title="Connection Error"
            description={error.message}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <span>
            {lastCheckedAt
              ? `Last checked: ${lastCheckedAt.toLocaleTimeString()}`
              : "Waiting for initial check..."}
          </span>
          {data?.timestamp && (
            <span className="font-mono text-text-muted">
              Server UTC: {new Date(data.timestamp).toISOString()}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
