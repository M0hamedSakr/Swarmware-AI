import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconButton } from "../components/ui";
import { renderWarehouseCanvas } from "./WarehouseRenderer";
import type {
  CanvasViewport,
  WarehouseCoord,
  WarehouseEditorTool,
  WarehouseGridData,
  SearchVisualizationOverlay,
} from "./warehouseTypes";
import type { RobotPath } from "./simulationEngine";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  canvasToGridCell,
  clientToCanvasPoint,
  getFittedViewport,
  zoomAroundPoint,
} from "./warehouseUtils";

interface WarehouseCanvasProps {
  grid: WarehouseGridData;
  activeTool: WarehouseEditorTool;
  showGrid: boolean;
  selectedCell: WarehouseCoord | null;
  onSelectCell: (coord: WarehouseCoord | null) => void;
  onCellAction: (row: number, col: number) => void;
  paths?: RobotPath[];
  searchOverlay?: SearchVisualizationOverlay | null;
  heightClassName?: string;
}

export function WarehouseCanvas({
  grid,
  activeTool,
  showGrid,
  selectedCell,
  onSelectCell,
  onCellAction,
  paths = [],
  searchOverlay = null,
  heightClassName = "h-[480px] sm:h-[540px]",
}: WarehouseCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [size, setSize] = useState({ width: 800, height: 500 });
  const [viewport, setViewport] = useState<CanvasViewport>(() =>
    getFittedViewport(800, 500, grid.rows, grid.cols),
  );
  const [hoveredCell, setHoveredCell] = useState<WarehouseCoord | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const dragStateRef = useRef<{
    active: boolean;
    panMode: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    panMode: false,
    moved: false,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const spaceHeldRef = useRef(false);
  const lastDimensionsRef = useRef({ rows: grid.rows, cols: grid.cols });
  const initializedFitRef = useRef(false);

  // Measure responsive container with ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const nextWidth = Math.max(280, Math.floor(rect.width));
      const nextHeight = Math.max(260, Math.floor(rect.height));

      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );

      if (!initializedFitRef.current) {
        initializedFitRef.current = true;
        setViewport(
          getFittedViewport(nextWidth, nextHeight, grid.rows, grid.cols),
        );
      }
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [grid.rows, grid.cols]);

  // Refit viewport when grid dimensions change
  useEffect(() => {
    const prev = lastDimensionsRef.current;
    if (prev.rows !== grid.rows || prev.cols !== grid.cols) {
      lastDimensionsRef.current = { rows: grid.rows, cols: grid.cols };
      setViewport(
        getFittedViewport(size.width, size.height, grid.rows, grid.cols),
      );
    }
  }, [grid.rows, grid.cols, size.width, size.height]);

  // Track Spacebar for temporary pan mode without leaking listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Space" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        spaceHeldRef.current = true;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceHeldRef.current = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // Render canvas frame via requestAnimationFrame whenever state updates
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(size.width * dpr);
    const targetH = Math.round(size.height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const frameId = window.requestAnimationFrame(() => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderWarehouseCanvas(ctx, {
        grid,
        viewport,
        width: size.width,
        height: size.height,
        showGrid,
        selectedCell,
        hoveredCell,
        paths,
        searchOverlay,
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [grid, viewport, size, showGrid, selectedCell, hoveredCell, paths, searchOverlay]);

  const handleZoomIn = useCallback(() => {
    setViewport((prev) =>
      zoomAroundPoint(
        prev,
        prev.zoom + ZOOM_STEP,
        size.width / 2,
        size.height / 2,
      ),
    );
  }, [size.width, size.height]);

  const handleZoomOut = useCallback(() => {
    setViewport((prev) =>
      zoomAroundPoint(
        prev,
        prev.zoom - ZOOM_STEP,
        size.width / 2,
        size.height / 2,
      ),
    );
  }, [size.width, size.height]);

  const handleResetZoom = useCallback(() => {
    setViewport(
      getFittedViewport(size.width, size.height, grid.rows, grid.cols),
    );
  }, [size.width, size.height, grid.rows, grid.cols]);

  // Support Ctrl/Meta + Wheel zoom without hijacking regular page scrolling
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const pt = clientToCanvasPoint(event.clientX, event.clientY, rect);
      const delta = event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
      setViewport((prev) => zoomAroundPoint(prev, prev.zoom + delta, pt.x, pt.y));
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.setPointerCapture(event.pointerId);

    const isMiddleClick = event.button === 1;
    const isPanRequested =
      isMiddleClick ||
      event.shiftKey ||
      spaceHeldRef.current ||
      activeTool === "SELECT";

    dragStateRef.current = {
      active: true,
      panMode: isPanRequested,
      moved: false,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
    };

    if (isMiddleClick || event.shiftKey || spaceHeldRef.current) {
      setIsPanning(true);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const point = clientToCanvasPoint(event.clientX, event.clientY, rect);

    const drag = dragStateRef.current;
    if (drag.active && drag.panMode) {
      const dx = event.clientX - drag.startClientX;
      const dy = event.clientY - drag.startClientY;

      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        drag.moved = true;
        setIsPanning(true);
      }

      if (drag.moved) {
        setViewport((prev) => ({
          ...prev,
          panX: drag.startPanX + dx,
          panY: drag.startPanY + dy,
        }));
        return;
      }
    }

    const cell = canvasToGridCell(
      point.x,
      point.y,
      viewport,
      grid.rows,
      grid.cols,
    );

    setHoveredCell((prev) => {
      if (!prev && !cell) return prev;
      if (prev && cell && prev.row === cell.row && prev.col === cell.col) {
        return prev;
      }
      return cell;
    });
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId);
    }

    const drag = dragStateRef.current;
    const wasMoved = drag.moved;
    dragStateRef.current.active = false;
    dragStateRef.current.moved = false;
    setIsPanning(false);

    if (wasMoved || event.button !== 0 || !canvas) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const point = clientToCanvasPoint(event.clientX, event.clientY, rect);
    const cell = canvasToGridCell(
      point.x,
      point.y,
      viewport,
      grid.rows,
      grid.cols,
    );

    if (!cell) {
      onSelectCell(null);
      return;
    }

    onSelectCell(cell);
    if (activeTool !== "SELECT") {
      onCellAction(cell.row, cell.col);
    }
  };

  const handlePointerLeave = () => {
    if (!dragStateRef.current.active) {
      setHoveredCell(null);
    }
  };

  const hoveredSummary = (() => {
    if (!hoveredCell) return null;
    const cellType = grid.cells[hoveredCell.row]?.[hoveredCell.col];
    if (!cellType) return null;
    const robot = grid.robots.find(
      (r) => r.row === hoveredCell.row && r.col === hoveredCell.col,
    );
    const station =
      grid.pickupPoints.find(
        (p) => p.row === hoveredCell.row && p.col === hoveredCell.col,
      ) ??
      grid.dropoffPoints.find(
        (d) => d.row === hoveredCell.row && d.col === hoveredCell.col,
      );

    const detail = robot
      ? `${robot.id} (${robot.motionState ?? robot.status})${robot.carryingTaskId ? ` · carrying ${robot.carryingTaskId}` : ""}`
      : station
        ? `${station.id} (${station.type})`
        : cellType;

    return `Row ${hoveredCell.row}, Col ${hoveredCell.col} · ${detail}`;
  })();

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-white shadow-[var(--sw-shadow-sm)]">
      <div
        ref={containerRef}
        className={`relative w-full overflow-hidden bg-surface-gray ${heightClassName}`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          aria-label="Interactive 2D warehouse grid canvas"
          className={`block h-full w-full touch-none select-none ${
            isPanning
              ? "cursor-grabbing"
              : activeTool === "SELECT"
                ? "cursor-pointer"
                : "cursor-crosshair"
          }`}
        />

        {/* Floating coordinate tooltip */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-border-subtle bg-surface-white/95 px-3 py-1.5 font-mono text-[11px] font-semibold text-text-main shadow-[var(--sw-shadow-xs)] backdrop-blur-xs">
            {hoveredSummary ?? "Hover cell to inspect coordinates"}
          </div>
        </div>

        {/* Floating Zoom Controls */}
        <div className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-white/95 p-1.5 shadow-[var(--sw-shadow-sm)] backdrop-blur-xs">
          <IconButton
            label="Zoom out"
            onClick={handleZoomOut}
            disabled={viewport.zoom <= MIN_ZOOM}
            className="h-8 w-8"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </IconButton>

          <span
            aria-label="Current zoom level"
            className="min-w-12 text-center font-mono text-[11px] font-semibold text-text-main"
          >
            {Math.round(viewport.zoom * 100)}%
          </span>

          <IconButton
            label="Zoom in"
            onClick={handleZoomIn}
            disabled={viewport.zoom >= MAX_ZOOM}
            className="h-8 w-8"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </IconButton>

          <IconButton
            label="Reset zoom"
            variant="cyan"
            onClick={handleResetZoom}
            className="h-8 w-8"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </IconButton>
        </div>
      </div>

      {/* Legend & Interaction Hint Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-surface-white px-4 py-2.5 text-[11px] text-text-secondary">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-[#94A3B8] bg-[#E8EEF2]" />
            Shelf
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="flex h-3 w-3 items-center justify-center rounded border border-text-secondary bg-[#DFE6EC] text-[8px] font-bold text-text-secondary">
              ✕
            </span>
            Obstacle
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-brand-orange bg-soft-orange" />
            Pickup
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded border border-brand-cyan bg-soft-cyan" />
            Drop-off
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-brand-cyan" />
            Available Robot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-brand-orange" />
            Busy Robot
          </span>
        </div>

        <span className="text-[11px] text-text-muted">
          Drag in Select mode (or Shift+Drag) to pan · Ctrl+Scroll or buttons to zoom
        </span>
      </div>
    </div>
  );
}
