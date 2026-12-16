import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
} from "lucide-react";
import { ROBOT_STATUS_TONE } from "../../theme/tokens";
import type { Robot, RobotStatus } from "../../types";
import { SectionHeader, StatusBadge } from "../ui";

interface RobotStatusPanelProps {
  robots: Robot[];
}

function getAvailabilityLabel(status: RobotStatus): string {
  switch (status) {
    case "Available":
      return "Ready for task";
    case "Busy":
      return "1 task active";
    case "Charging":
      return "At charging bay";
    case "Offline":
      return "Unavailable";
  }
}

function BatteryIndicator({
  battery,
  status,
}: {
  battery: number;
  status: RobotStatus;
}) {
  const barColor =
    battery >= 65
      ? "bg-brand-cyan"
      : battery >= 30
        ? "bg-brand-orange"
        : "bg-status-error";

  const Icon =
    status === "Charging"
      ? BatteryCharging
      : battery >= 75
        ? BatteryFull
        : battery >= 35
          ? BatteryMedium
          : BatteryLow;

  return (
    <div className="flex items-center gap-2">
      <Icon
        className="h-3.5 w-3.5 shrink-0 text-text-secondary"
        aria-hidden="true"
      />
      <div className="h-2 w-16 overflow-hidden rounded-full bg-border-subtle">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(0, battery))}%` }}
        />
      </div>
      <span className="w-8 text-right font-mono text-xs font-semibold text-text-main">
        {battery}%
      </span>
    </div>
  );
}

export function RobotStatusPanel({ robots }: RobotStatusPanelProps) {
  return (
    <section
      aria-label="Robot Fleet Status"
      className="flex flex-col rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
    >
      <SectionHeader
        title="Robot Status"
        subtitle="Live fleet roster · max 1 active task per robot"
        actions={
          <span className="font-mono text-xs font-semibold text-text-secondary">
            {robots.length} units
          </span>
        }
      />

      <div className="mt-4 space-y-2.5 overflow-y-auto pr-0.5">
        {robots.map((robot) => (
          <div
            key={robot.id}
            className="flex flex-col gap-2.5 rounded-lg border border-border-subtle bg-surface-gray p-3 transition-colors duration-150 hover:border-soft-cyan-border hover:bg-soft-cyan/25 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-text-main">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      robot.status === "Busy"
                        ? "bg-brand-orange"
                        : robot.status === "Available"
                          ? "bg-brand-cyan"
                          : robot.status === "Charging"
                            ? "bg-status-success"
                            : "bg-text-muted"
                    }`}
                    aria-hidden="true"
                  />
                  {robot.id}
                </span>

                <StatusBadge
                  label={robot.status}
                  tone={ROBOT_STATUS_TONE[robot.status]}
                />

                <span className="text-[11px] font-medium text-text-secondary">
                  {getAvailabilityLabel(robot.status)}
                </span>
              </div>

              <p className="mt-1 truncate text-xs text-text-secondary">
                Task:{" "}
                <span className="font-mono font-semibold text-text-main">
                  {robot.currentTaskId ?? "None"}
                </span>{" "}
                · {robot.zone}
              </p>
              <p className="mt-1 text-[11px] text-text-muted">
                Grid position · row {robot.position.y}, col {robot.position.x}
              </p>
            </div>

            <BatteryIndicator battery={robot.battery} status={robot.status} />
          </div>
        ))}
      </div>
    </section>
  );
}
