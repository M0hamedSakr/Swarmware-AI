export type RobotStatus = "Available" | "Busy" | "Charging" | "Offline";

export interface GridCoord {
  x: number;
  y: number;
}

export interface Robot {
  id: string;
  model: string;
  status: RobotStatus;
  battery: number;
  currentTaskId: string | null;
  position: GridCoord;
  zone: string;
}
