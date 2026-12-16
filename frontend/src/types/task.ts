export type TaskPriority = "Low" | "Medium" | "High" | "Critical";

export type TaskStatus = "Pending" | "Assigned" | "In Progress" | "Completed" | "Failed";

export interface WarehouseTask {
  id: string;
  pickupLocation: string;
  dropOffLocation: string;
  priority: TaskPriority;
  status: TaskStatus;
  assignedRobotId: string | null;
  createdAt: string;
}

export interface CreateTaskInput {
  pickupLocation: string;
  dropOffLocation: string;
  priority: TaskPriority;
}
