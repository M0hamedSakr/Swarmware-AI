import { ArrowUpRight } from "lucide-react";
import { useMemo, useState } from "react";
import {
  WarehouseCanvas,
  computeWarehouseStats,
  getSelectedCellDetails,
  type WarehouseCoord,
  type WarehouseGridData,
} from "../../simulation";
import type { RobotPath } from "../../simulation";
import type { SimulationStatus } from "../../types";
import { SecondaryButton, SectionHeader, StatusBadge } from "../ui";

interface WarehousePreviewPanelProps {
  grid: WarehouseGridData;
  onOpenEditor: () => void;
  paths?: RobotPath[];
  simulationStatus?: SimulationStatus | null;
}

export function WarehousePreviewPanel({
  grid,
  onOpenEditor,
  paths = [],
  simulationStatus = null,
}: WarehousePreviewPanelProps) {
  const [selectedCell, setSelectedCell] = useState<WarehouseCoord | null>(null);

  const stats = useMemo(() => computeWarehouseStats(grid), [grid]);
  const selectedDetails = useMemo(() => {
    if (!selectedCell) return null;
    return getSelectedCellDetails(grid, selectedCell.row, selectedCell.col);
  }, [grid, selectedCell]);

  return (
    <section
      aria-label="Interactive Warehouse Canvas Preview"
      className="flex flex-col rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
    >
      <SectionHeader
        title="Warehouse Digital Twin"
        subtitle="Configured floor plan · live robot routes appear during an active run."
        badge={
          <StatusBadge
            label={simulationStatus ?? "CONFIGURED"}
            tone={simulationStatus === "RUNNING" ? "success" : simulationStatus ? "cyan" : "neutral"}
            pulseDot={simulationStatus === "RUNNING"}
          />
        }
        actions={
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-border-subtle bg-surface-gray px-2.5 py-1 font-mono text-[11px] font-semibold text-text-main">
              {stats.rows} × {stats.cols}
            </span>
            <SecondaryButton onClick={onOpenEditor} className="px-3 py-1.5">
              Open Editor
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </SecondaryButton>
          </div>
        }
      />

      <div className="mt-4">
        <WarehouseCanvas
          grid={grid}
          activeTool="SELECT"
          showGrid
          selectedCell={selectedCell}
          onSelectCell={setSelectedCell}
          onCellAction={() => {}}
          paths={paths}
          heightClassName="h-[300px] sm:h-[360px] xl:h-[390px]"
        />
      </div>

      {selectedDetails && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-soft-orange-border bg-soft-orange/60 px-3.5 py-2 text-xs">
          <span className="font-mono font-semibold text-text-main">
            Selected: Row {selectedDetails.row}, Col {selectedDetails.col} ·{" "}
            {selectedDetails.cellType}
          </span>
          <span className="text-text-secondary">
            {selectedDetails.robot
              ? `${selectedDetails.robot.id} (${selectedDetails.robot.status}, ${selectedDetails.robot.battery}% battery)`
              : selectedDetails.station
                ? `Station ${selectedDetails.station.id} (${selectedDetails.station.type})`
                : selectedDetails.walkable
                  ? "Walkable cell"
                  : "Blocked cell"}
          </span>
        </div>
      )}
    </section>
  );
}
