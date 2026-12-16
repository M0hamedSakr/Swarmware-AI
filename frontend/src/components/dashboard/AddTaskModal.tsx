import { useEffect, useState, type FormEvent } from "react";
import type { CreateTaskInput, TaskPriority, WarehouseTask } from "../../types";
import {
  Modal,
  NotificationBanner,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
} from "../ui";

interface AddTaskModalProps {
  isOpen: boolean;
  editingTask?: WarehouseTask | null;
  onClose: () => void;
  onCreateTask: (input: CreateTaskInput) => void | Promise<void>;
  onUpdateTask?: (taskId: string, input: CreateTaskInput) => void | Promise<void>;
  pickupLocations: Array<{ id: string; row: number; col: number }>;
  dropOffLocations: Array<{ id: string; row: number; col: number }>;
}

interface FormErrors {
  pickupLocation?: string;
  dropOffLocation?: string;
  priority?: string;
}

const PRIORITY_OPTIONS: TaskPriority[] = ["Low", "Medium", "High", "Critical"];

export function AddTaskModal({
  isOpen,
  editingTask = null,
  onClose,
  onCreateTask,
  onUpdateTask,
  pickupLocations,
  dropOffLocations,
}: AddTaskModalProps) {
  const isEditing = Boolean(editingTask);

  const [pickupLocation, setPickupLocation] = useState("");
  const [dropOffLocation, setDropOffLocation] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  useEffect(() => {
    if (!isOpen) return;

    const initTimer = window.setTimeout(() => {
      if (editingTask) {
        setPickupLocation(editingTask.pickupLocation);
        setDropOffLocation(editingTask.dropOffLocation);
        setPriority(editingTask.priority);
      } else {
        setPickupLocation(pickupLocations[0]?.id ?? "");
        setDropOffLocation(dropOffLocations[0]?.id ?? "");
        setPriority("Medium");
      }
      setErrors({});
      setSubmitError(null);
    }, 10);

    return () => {
      window.clearTimeout(initTimer);
    };
  }, [isOpen, editingTask, pickupLocations, dropOffLocations]);

  const resetAndClose = () => {
    if (isSaving) return;
    setPickupLocation("");
    setDropOffLocation("");
    setPriority("Medium");
    setErrors({});
    setSubmitError(null);
    onClose();
  };

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};
    const pickup = pickupLocation.trim();
    const dropOff = dropOffLocation.trim();

    if (!pickup || !pickupLocations.some((location) => location.id === pickup)) {
      nextErrors.pickupLocation = pickupLocations.length
        ? "Choose a pickup point from the current warehouse."
        : "Add a pickup point in the warehouse editor first.";
    }
    if (!dropOff || !dropOffLocations.some((location) => location.id === dropOff)) {
      nextErrors.dropOffLocation = dropOffLocations.length
        ? "Choose a drop-off point from the current warehouse."
        : "Add a drop-off point in the warehouse editor first.";
    }
    if (pickup && dropOff && pickup.toLowerCase() === dropOff.toLowerCase()) {
      nextErrors.dropOffLocation =
        "Drop-off location must differ from pickup location.";
    }
    if (!PRIORITY_OPTIONS.includes(priority)) {
      nextErrors.priority = "Please select a valid task priority.";
    }

    return nextErrors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload: CreateTaskInput = {
      pickupLocation: pickupLocation.trim(),
      dropOffLocation: dropOffLocation.trim(),
      priority,
    };

    setIsSaving(true);
    setSubmitError(null);
    try {
      if (editingTask && onUpdateTask) {
        await onUpdateTask(editingTask.id, payload);
      } else {
        await onCreateTask(payload);
      }
      setPickupLocation("");
      setDropOffLocation("");
      setPriority("Medium");
      setErrors({});
      onClose();
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "The task could not be saved. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) resetAndClose();
      }}
      eyebrow={isEditing ? `Edit ${editingTask?.id}` : "New Delivery Task"}
      title={isEditing ? "Edit Delivery Task" : "Add Delivery Task"}
      titleId="add-task-modal-title"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <SelectInput
          id="pickup-location"
          label="Pickup Location"
          required
          value={pickupLocation}
          onChange={(e) => {
            setPickupLocation(e.target.value);
            if (errors.pickupLocation) {
              setErrors((prev) => ({ ...prev, pickupLocation: undefined }));
            }
          }}
          options={pickupLocations.map((location) => ({
            value: location.id,
            label: `${location.id} · (${location.row}, ${location.col})`,
          }))}
          error={errors.pickupLocation}
        />

        <SelectInput
          id="dropoff-location"
          label="Drop-off Location"
          required
          value={dropOffLocation}
          onChange={(e) => {
            setDropOffLocation(e.target.value);
            if (errors.dropOffLocation) {
              setErrors((prev) => ({ ...prev, dropOffLocation: undefined }));
            }
          }}
          options={dropOffLocations.map((location) => ({
            value: location.id,
            label: `${location.id} · (${location.row}, ${location.col})`,
          }))}
          error={errors.dropOffLocation}
        />

        <SelectInput
          id="task-priority"
          label="Priority"
          required
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          options={PRIORITY_OPTIONS.map((opt) => ({
            value: opt,
            label: opt,
          }))}
          error={errors.priority}
        />

        <NotificationBanner
          tone="info"
          title={isEditing ? "Task Updated" : "Queued as Pending"}
          description={
            isEditing
              ? "Changes apply to the active simulation task queue."
              : "New tasks join the queue and are dispatched to available robots when the simulation runs."
          }
        />

        {submitError && <NotificationBanner tone="error" title="Could not save task" description={submitError} />}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <SecondaryButton onClick={resetAndClose} disabled={isSaving}>Cancel</SecondaryButton>
          <PrimaryButton type="submit" disabled={isSaving}>
            {isSaving ? "Saving…" : isEditing ? "Save Changes" : "Create Task"}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}
