import {
  Bot,
  Eraser,
  MapPin,
  MousePointer,
  PackageOpen,
  ShieldAlert,
  Warehouse,
} from "lucide-react";
import type { ComponentType } from "react";
import type { WarehouseEditorTool } from "./warehouseTypes";

interface WarehouseToolbarProps {
  activeTool: WarehouseEditorTool;
  onSelectTool: (tool: WarehouseEditorTool) => void;
}

const TOOL_ITEMS: Array<{
  id: WarehouseEditorTool;
  label: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  tone: "cyan" | "orange" | "danger";
}> = [
  {
    id: "SELECT",
    label: "Select",
    hint: "Inspect cells & drag to pan",
    icon: MousePointer,
    tone: "cyan",
  },
  {
    id: "ADD_SHELF",
    label: "Add Shelf",
    hint: "Place non-walkable rack cell",
    icon: Warehouse,
    tone: "orange",
  },
  {
    id: "ADD_OBSTACLE",
    label: "Add Obstacle",
    hint: "Place blocked obstacle cell",
    icon: ShieldAlert,
    tone: "orange",
  },
  {
    id: "ADD_PICKUP",
    label: "Add Pickup",
    hint: "Place orange pickup station",
    icon: PackageOpen,
    tone: "orange",
  },
  {
    id: "ADD_DROPOFF",
    label: "Add Drop-off",
    hint: "Place cyan drop-off station",
    icon: MapPin,
    tone: "cyan",
  },
  {
    id: "ADD_ROBOT",
    label: "Add Robot",
    hint: "Place autonomous robot unit",
    icon: Bot,
    tone: "cyan",
  },
  {
    id: "ERASE",
    label: "Erase",
    hint: "Remove element from cell",
    icon: Eraser,
    tone: "danger",
  },
];

export function WarehouseToolbar({
  activeTool,
  onSelectTool,
}: WarehouseToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Warehouse Editor Tools"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface-white p-3 shadow-[var(--sw-shadow-xs)]"
    >
      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
        Editor Tools
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        {TOOL_ITEMS.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;

          let activeClass =
            "border-brand-orange bg-brand-orange text-surface-white shadow-[var(--sw-shadow-xs)]";
          if (isActive && tool.tone === "cyan") {
            activeClass =
              "border-brand-cyan bg-soft-cyan text-[#167C8B] ring-1 ring-brand-cyan";
          } else if (isActive && tool.tone === "danger") {
            activeClass =
              "border-status-error bg-status-error text-surface-white";
          }

          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectTool(tool.id)}
              title={tool.hint}
              aria-pressed={isActive}
              className={[
                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:outline-none",
                isActive
                  ? activeClass
                  : "border-border-subtle bg-surface-gray text-text-main hover:border-soft-cyan-border hover:bg-soft-cyan/60",
              ].join(" ")}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tool.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
