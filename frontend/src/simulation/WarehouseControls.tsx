import { Grid3X3, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  DangerButton,
  Modal,
  NotificationBanner,
  PrimaryButton,
  SecondaryButton,
} from "../components/ui";
import {
  MAX_WAREHOUSE_COLS,
  MAX_WAREHOUSE_ROWS,
  MIN_WAREHOUSE_COLS,
  MIN_WAREHOUSE_ROWS,
} from "./WarehouseGrid";

interface WarehouseControlsProps {
  rows: number;
  cols: number;
  showGrid: boolean;
  onToggleGrid: () => void;
  onResizeGrid: (rows: number, cols: number) => void;
  onGenerateDefault: () => void;
  onResetWarehouse: () => void;
  onClearWarehouse: () => void;
}

type ConfirmActionType = "reset" | "clear" | null;

function GridSizeForm({
  rows,
  cols,
  onResizeGrid,
}: {
  rows: number;
  cols: number;
  onResizeGrid: (rows: number, cols: number) => void;
}) {
  const [draftRows, setDraftRows] = useState(String(rows));
  const [draftCols, setDraftCols] = useState(String(cols));
  const [sizeError, setSizeError] = useState<string | null>(null);

  const handleApplyGridSize = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedRows = Number.parseInt(draftRows, 10);
    const parsedCols = Number.parseInt(draftCols, 10);

    if (
      Number.isNaN(parsedRows) ||
      parsedRows < MIN_WAREHOUSE_ROWS ||
      parsedRows > MAX_WAREHOUSE_ROWS
    ) {
      setSizeError(
        `Rows must be between ${MIN_WAREHOUSE_ROWS} and ${MAX_WAREHOUSE_ROWS}.`,
      );
      return;
    }

    if (
      Number.isNaN(parsedCols) ||
      parsedCols < MIN_WAREHOUSE_COLS ||
      parsedCols > MAX_WAREHOUSE_COLS
    ) {
      setSizeError(
        `Columns must be between ${MIN_WAREHOUSE_COLS} and ${MAX_WAREHOUSE_COLS}.`,
      );
      return;
    }

    setSizeError(null);
    onResizeGrid(parsedRows, parsedCols);
  };

  return (
    <form
      onSubmit={handleApplyGridSize}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
        Grid Size
      </span>

      <label className="flex items-center gap-1.5 text-xs text-text-secondary">
        <span>Rows</span>
        <input
          type="number"
          aria-label="Grid rows"
          min={MIN_WAREHOUSE_ROWS}
          max={MAX_WAREHOUSE_ROWS}
          value={draftRows}
          onChange={(e) => {
            setDraftRows(e.target.value);
            if (sizeError) setSizeError(null);
          }}
          className="w-16 rounded-lg border border-border-subtle bg-surface-white px-2.5 py-1.5 font-mono text-xs font-semibold text-text-main focus:border-brand-cyan focus:ring-2 focus:ring-brand-cyan/25 focus:outline-none"
        />
      </label>

      <span className="text-xs text-text-muted">×</span>

      <label className="flex items-center gap-1.5 text-xs text-text-secondary">
        <span>Cols</span>
        <input
          type="number"
          aria-label="Grid columns"
          min={MIN_WAREHOUSE_COLS}
          max={MAX_WAREHOUSE_COLS}
          value={draftCols}
          onChange={(e) => {
            setDraftCols(e.target.value);
            if (sizeError) setSizeError(null);
          }}
          className="w-16 rounded-lg border border-border-subtle bg-surface-white px-2.5 py-1.5 font-mono text-xs font-semibold text-text-main focus:border-brand-cyan focus:ring-2 focus:ring-brand-cyan/25 focus:outline-none"
        />
      </label>

      <SecondaryButton type="submit" className="px-3 py-1.5">
        Apply Size
      </SecondaryButton>

      {sizeError && (
        <span className="text-xs font-medium text-status-error">
          {sizeError}
        </span>
      )}
    </form>
  );
}

export function WarehouseControls({
  rows,
  cols,
  showGrid,
  onToggleGrid,
  onResizeGrid,
  onGenerateDefault,
  onResetWarehouse,
  onClearWarehouse,
}: WarehouseControlsProps) {
  const [confirmAction, setConfirmAction] = useState<ConfirmActionType>(null);

  const handleConfirm = () => {
    if (confirmAction === "reset") {
      onResetWarehouse();
    } else if (confirmAction === "clear") {
      onClearWarehouse();
    }
    setConfirmAction(null);
  };

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-white p-3.5 shadow-[var(--sw-shadow-xs)] xl:flex-row xl:items-center xl:justify-between">
        <GridSizeForm
          key={`${rows}-${cols}`}
          rows={rows}
          cols={cols}
          onResizeGrid={onResizeGrid}
        />

        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            className="px-3 py-1.5"
          >
            <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
            {showGrid ? "Hide Grid" : "Show Grid"}
          </SecondaryButton>

          <PrimaryButton onClick={onGenerateDefault} className="px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Generate Default Warehouse
          </PrimaryButton>

          <SecondaryButton
            onClick={() => setConfirmAction("reset")}
            className="px-3 py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Warehouse
          </SecondaryButton>

          <DangerButton
            onClick={() => setConfirmAction("clear")}
            className="px-3 py-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Warehouse
          </DangerButton>
        </div>
      </div>

      <Modal
        isOpen={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        eyebrow="Warehouse Confirmation"
        title={
          confirmAction === "reset"
            ? "Reset Warehouse Layout?"
            : "Clear Entire Warehouse?"
        }
        titleId="warehouse-confirm-modal-title"
      >
        <div className="space-y-4">
          <NotificationBanner
            tone={confirmAction === "clear" ? "error" : "warning"}
            title={
              confirmAction === "reset"
                ? "Restore Default Sample Layout"
                : "Remove All Placed Elements"
            }
            description={
              confirmAction === "reset"
                ? "Resetting restores the default connected warehouse with shelves, obstacles, pickup/drop-off points, and three starting robots. Any custom edits will be replaced."
                : "Clearing removes every shelf, obstacle, pickup point, drop-off point, and robot from the current grid."
            }
          />

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <SecondaryButton onClick={() => setConfirmAction(null)}>
              Cancel
            </SecondaryButton>
            {confirmAction === "clear" ? (
              <DangerButton onClick={handleConfirm}>
                Confirm Clear
              </DangerButton>
            ) : (
              <PrimaryButton onClick={handleConfirm}>
                Confirm Reset
              </PrimaryButton>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
