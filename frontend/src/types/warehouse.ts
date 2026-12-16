import type { GridCoord } from "./robot";

export type WarehouseMarkerType = "pickup" | "dropoff" | "charging";

export interface WarehouseMarker {
  id: string;
  label: string;
  type: WarehouseMarkerType;
  position: GridCoord;
}

export interface WarehouseShelfBlock {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WarehousePreviewLayout {
  columns: number;
  rows: number;
  shelves: WarehouseShelfBlock[];
  obstacles: GridCoord[];
  markers: WarehouseMarker[];
}
