import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { TASK_PRIORITY_TONE, TASK_STATUS_TONE } from "../../theme/tokens";
import type { WarehouseTask } from "../../types";
import {
  DataTable,
  DangerButton,
  EmptyState,
  IconButton,
  Modal,
  NotificationBanner,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  StatusBadge,
  type DataTableColumn,
} from "../ui";

interface TaskManagementPanelProps {
  tasks: WarehouseTask[];
  onOpenAddTask: () => void;
  onEditTask?: (task: WarehouseTask) => void;
  onDeleteTask?: (task: WarehouseTask) => Promise<void>;
}

interface TaskNotice {
  tone: "success" | "error";
  title: string;
  description: string;
}

export function TaskManagementPanel({
  tasks,
  onOpenAddTask,
  onEditTask,
  onDeleteTask,
}: TaskManagementPanelProps) {
  const [taskToDelete, setTaskToDelete] = useState<WarehouseTask | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<TaskNotice | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const closeDeleteDialog = () => {
    if (isDeleting) return;
    setTaskToDelete(null);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!taskToDelete || !onDeleteTask || isDeleting) return;
    const task = taskToDelete;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteTask(task);
      setTaskToDelete(null);
      setNotice({
        tone: "success",
        title: "Task deleted",
        description: `${task.id} was removed from the task queue.`,
      });
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "The task could not be deleted. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: DataTableColumn<WarehouseTask>[] = [
    {
      key: "id",
      header: "Task ID",
      cellClassName: "font-mono text-xs font-bold text-brand-orange",
      render: (task) => task.id,
    },
    {
      key: "pickup",
      header: "Pickup Location",
      cellClassName: "text-xs font-medium text-text-main",
      render: (task) => task.pickupLocation,
    },
    {
      key: "dropoff",
      header: "Drop-off Location",
      cellClassName: "text-xs font-medium text-text-main",
      render: (task) => task.dropOffLocation,
    },
    {
      key: "priority",
      header: "Priority",
      render: (task) => (
        <StatusBadge
          label={task.priority}
          tone={TASK_PRIORITY_TONE[task.priority]}
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (task) => (
        <StatusBadge
          label={task.status}
          tone={TASK_STATUS_TONE[task.status]}
        />
      ),
    },
    {
      key: "robot",
      header: "Robot",
      align: "right",
      cellClassName: "font-mono text-xs text-text-secondary",
      render: (task) => task.assignedRobotId ?? "Unassigned",
    },
  ];

  if (onEditTask || onDeleteTask) {
    columns.push({
      key: "actions",
      header: "Action",
      align: "right",
      render: (task) => (
        <div className="flex items-center justify-end gap-1.5">
          {onEditTask && (
            <IconButton
              label={`Edit ${task.id}`}
              title={`Edit ${task.id}`}
              variant="cyan"
              onClick={() => onEditTask(task)}
              className="h-8 w-8"
            >
              <Pencil className="h-3.5 w-3.5" />
            </IconButton>
          )}
          {onDeleteTask && (
            <IconButton
              label={`Delete ${task.id}`}
              title="Delete Task"
              variant="neutral"
              onClick={() => {
                setDeleteError(null);
                setTaskToDelete(task);
              }}
              disabled={isDeleting}
              className="h-8 w-8 hover:border-status-error/50 hover:bg-status-error-soft hover:text-status-error"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </IconButton>
          )}
        </div>
      ),
    });
  }

  return (
    <section
      aria-label="Task Management Queue"
      className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]"
    >
      <SectionHeader
        title="Task Management"
        subtitle="Delivery queue · task updates apply directly to the simulation"
        actions={
          <PrimaryButton onClick={onOpenAddTask}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Task
          </PrimaryButton>
        }
      />

      {notice && (
        <div className="mt-4">
          <NotificationBanner
            tone={notice.tone}
            title={notice.title}
            description={notice.description}
          />
        </div>
      )}

      <div className="mt-4">
        <DataTable
          columns={columns}
          data={tasks}
          getRowKey={(task) => task.id}
          emptyState={
            <EmptyState
              icon={ClipboardList}
              title="No Tasks Queued"
              description="Create a delivery task to dispatch a robot."
              action={
                <PrimaryButton onClick={onOpenAddTask}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Task
                </PrimaryButton>
              }
            />
          }
        />
      </div>

      <Modal
        isOpen={Boolean(taskToDelete)}
        onClose={closeDeleteDialog}
        eyebrow={taskToDelete ? `Task ${taskToDelete.id}` : "Confirm deletion"}
        title="Delete this task?"
        titleId="delete-task-modal-title"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-text-secondary">
            Are you sure you want to delete this task?
          </p>
          {taskToDelete && (
            <div className="rounded-lg border border-border-subtle bg-surface-gray px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">Task ID</p>
              <p className="mt-1 font-mono text-sm font-bold text-text-main">{taskToDelete.id}</p>
            </div>
          )}
          {deleteError && (
            <NotificationBanner tone="error" title="Could not delete task" description={deleteError} />
          )}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <SecondaryButton onClick={closeDeleteDialog} disabled={isDeleting}>
              Cancel
            </SecondaryButton>
            <DangerButton onClick={() => void confirmDelete()} disabled={isDeleting}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isDeleting ? "Deleting…" : "Delete Task"}
            </DangerButton>
          </div>
        </div>
      </Modal>
    </section>
  );
}
