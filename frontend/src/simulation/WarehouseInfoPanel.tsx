import { Bot, Compass, Grid, MapPin, PackageOpen, ShieldAlert, Warehouse } from "lucide-react";
import { SectionHeader, StatusBadge } from "../components/ui";
import type { SelectedCellDetails, WarehouseStats } from "./warehouseTypes";

interface WarehouseInfoPanelProps {
  stats: WarehouseStats;
  selectedDetails: SelectedCellDetails | null;
}

const ROBOT_STATUS_BADGE_TONE = {
  AVAILABLE: "cyan",
  BUSY: "orange",
  CHARGING: "success",
  OFFLINE: "neutral",
} as const;

export function WarehouseInfoPanel({
  stats,
  selectedDetails,
}: WarehouseInfoPanelProps) {
  const statRows = [
    {
      label: "Warehouse Dimensions",
      value: `${stats.rows} × ${stats.cols}`,
      icon: Grid,
      tone: "text-text-main",
    },
    {
      label: "Total Grid Cells",
      value: stats.totalCells,
      icon: Grid,
      tone: "text-text-main",
    },
    {
      label: "Walkable Cells",
      value: stats.walkableCells,
      icon: Compass,
      tone: "text-[#167C8B]",
    },
    {
      label: "Blocked Cells",
      value: stats.blockedCells,
      icon: ShieldAlert,
      tone: "text-text-secondary",
    },
    {
      label: "Shelves",
      value: stats.shelfCount,
      icon: Warehouse,
      tone: "text-text-main",
    },
    {
      label: "Obstacles",
      value: stats.obstacleCount,
      icon: ShieldAlert,
      tone: "text-text-secondary",
    },
    {
      label: "Robots",
      value: stats.robotCount,
      icon: Bot,
      tone: "text-[#167C8B]",
    },
    {
      label: "Pickup Points",
      value: stats.pickupCount,
      icon: PackageOpen,
      tone: "text-brand-orange",
    },
    {
      label: "Drop-off Points",
      value: stats.dropoffCount,
      icon: MapPin,
      tone: "text-[#167C8B]",
    },
  ] as const;

  return (
    <aside
      aria-label="Warehouse Statistics and Inspector"
      className="flex flex-col gap-4"
    >
      <section className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
        <SectionHeader
          eyebrow="Live Grid Metrics"
          title="Warehouse Information"
          subtitle="Calculated dynamically from the current grid state."
        />

        <dl className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
          {statRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-gray px-3.5 py-2.5"
              >
                <dt className="flex items-center gap-2 text-xs font-medium text-text-secondary">
                  <Icon className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  <span>{row.label}</span>
                </dt>
                <dd className={`font-mono text-sm font-bold ${row.tone}`}>
                  {row.value}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section
        aria-label="Selected Cell Details"
        className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
      >
        <SectionHeader
          eyebrow="Cell Inspector"
          title="Selected Cell"
          actions={
            selectedDetails ? (
              <StatusBadge
                label={`(${selectedDetails.row}, ${selectedDetails.col})`}
                tone="orange"
                showDot={false}
              />
            ) : undefined
          }
        />

        {!selectedDetails ? (
          <p className="mt-4 rounded-lg border border-dashed border-border-subtle bg-surface-gray px-4 py-5 text-center text-xs text-text-secondary">
            Click any cell on the warehouse canvas to inspect its coordinates,
            walkability, and assigned element.
          </p>
        ) : (
          <div className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
                <span className="text-text-secondary">Coordinates</span>
                <p className="mt-1 font-mono font-bold text-text-main">
                  Row {selectedDetails.row}, Col {selectedDetails.col}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
                <span className="text-text-secondary">Walkability</span>
                <div className="mt-1">
                  <StatusBadge
                    label={selectedDetails.walkable ? "Walkable" : "Blocked"}
                    tone={selectedDetails.walkable ? "cyan" : "neutral"}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
              <span className="text-text-secondary">Cell Type</span>
              <p className="mt-1 font-mono font-semibold text-text-main">
                {selectedDetails.cellType}
              </p>
            </div>

            {selectedDetails.station && (
              <div
                className={`rounded-lg border p-3 ${
                  selectedDetails.station.type === "PICKUP"
                    ? "border-soft-orange-border bg-soft-orange"
                    : "border-soft-cyan-border bg-soft-cyan"
                }`}
              >
                <span className="text-text-secondary">Station Details</span>
                <div className="mt-1 flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-text-main">
                    {selectedDetails.station.id}
                  </span>
                  <StatusBadge
                    label={selectedDetails.station.type}
                    tone={
                      selectedDetails.station.type === "PICKUP"
                        ? "orange"
                        : "cyan"
                    }
                  />
                </div>
              </div>
            )}

            {selectedDetails.robot && (
              <div className="rounded-lg border border-soft-cyan-border bg-soft-cyan/60 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-text-main">
                    {selectedDetails.robot.id}
                  </span>
                  <StatusBadge
                    label={selectedDetails.robot.status}
                    tone={ROBOT_STATUS_BADGE_TONE[selectedDetails.robot.status]}
                  />
                </div>
                <div className="flex items-center justify-between text-text-secondary">
                  <span>Battery Level</span>
                  <span className="font-mono font-semibold text-text-main">
                    {selectedDetails.robot.battery}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-text-secondary">
                  <span>Current Task</span>
                  <span className="font-mono font-semibold text-text-main">
                    {selectedDetails.robot.currentTaskId ?? "None"}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </aside>
  );
}
