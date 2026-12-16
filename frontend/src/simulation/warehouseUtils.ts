import type { CanvasViewport, WarehouseCoord } from "./warehouseTypes";

export const BASE_CELL_SIZE = 44;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;
export const ZOOM_STEP = 0.2;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(zoom.toFixed(2))));
}

export function getFittedViewport(
  canvasWidth: number,
  canvasHeight: number,
  rows: number,
  cols: number,
  padding = 28,
): CanvasViewport {
  if (canvasWidth <= 0 || canvasHeight <= 0 || rows <= 0 || cols <= 0) {
    return { zoom: 1, panX: padding, panY: padding };
  }

  const worldWidth = cols * BASE_CELL_SIZE;
  const worldHeight = rows * BASE_CELL_SIZE;
  const availWidth = Math.max(80, canvasWidth - padding * 2);
  const availHeight = Math.max(80, canvasHeight - padding * 2);

  const fitZoom = clampZoom(
    Math.min(availWidth / worldWidth, availHeight / worldHeight, 1.35),
  );

  const renderedWidth = worldWidth * fitZoom;
  const renderedHeight = worldHeight * fitZoom;

  return {
    zoom: fitZoom,
    panX: Math.round((canvasWidth - renderedWidth) / 2),
    panY: Math.round((canvasHeight - renderedHeight) / 2),
  };
}

export function clientToCanvasPoint(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): { x: number; y: number } {
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

export function canvasToGridCell(
  canvasX: number,
  canvasY: number,
  viewport: CanvasViewport,
  rows: number,
  cols: number,
): WarehouseCoord | null {
  const cellPx = BASE_CELL_SIZE * viewport.zoom;
  if (cellPx <= 0) return null;

  const col = Math.floor((canvasX - viewport.panX) / cellPx);
  const row = Math.floor((canvasY - viewport.panY) / cellPx);

  if (row < 0 || row >= rows || col < 0 || col >= cols) {
    return null;
  }

  return { row, col };
}

export function zoomAroundPoint(
  viewport: CanvasViewport,
  nextZoom: number,
  focalX: number,
  focalY: number,
): CanvasViewport {
  const clamped = clampZoom(nextZoom);
  const scaleRatio = clamped / viewport.zoom;

  return {
    zoom: clamped,
    panX: focalX - (focalX - viewport.panX) * scaleRatio,
    panY: focalY - (focalY - viewport.panY) * scaleRatio,
  };
}
