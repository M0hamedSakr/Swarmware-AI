import type {
  RobotStatus,
  TaskPriority,
  TaskStatus,
} from "../types";

export const BRAND_TOKENS = {
  orange: "#FF851B",
  cyan: "#38C6D8",
  softOrange: "#FFF0E0",
  softCyan: "#E3F9FC",
  white: "#FFFFFF",
  mainText: "#253746",
  secondaryText: "#718096",
  mutedText: "#A0AEC0",
  border: "#E8EEF2",
  lightGraySurface: "#F8FAFC",
  success: "#22A06B",
  warning: "#F0A52B",
  error: "#E05252",
  info: "#38C6D8",
} as const;

export const CHART_SERIES_TOKENS = {
  primary: BRAND_TOKENS.orange,
  secondary: BRAND_TOKENS.cyan,
  completed: BRAND_TOKENS.success,
  reference: BRAND_TOKENS.mutedText,
  gridLine: BRAND_TOKENS.border,
  background: BRAND_TOKENS.white,
} as const;

export type CardVariant = "white" | "soft-orange" | "soft-cyan" | "subtle";

export const CARD_VARIANT_CLASSES: Record<CardVariant, string> = {
  white:
    "border border-border-subtle bg-surface-white shadow-[var(--sw-shadow-xs)]",
  "soft-orange":
    "border border-soft-orange-border bg-soft-orange shadow-[var(--sw-shadow-xs)]",
  "soft-cyan":
    "border border-soft-cyan-border bg-soft-cyan shadow-[var(--sw-shadow-xs)]",
  subtle:
    "border border-border-subtle bg-surface-gray shadow-[var(--sw-shadow-xs)]",
};

export type StatusTone =
  | "orange"
  | "cyan"
  | "success"
  | "warning"
  | "error"
  | "neutral";

export const STATUS_TONE_CLASSES: Record<
  StatusTone,
  { badge: string; dot: string }
> = {
  orange: {
    badge: "border-soft-orange-border bg-soft-orange text-[#B85200]",
    dot: "bg-brand-orange",
  },
  cyan: {
    badge: "border-soft-cyan-border bg-soft-cyan text-[#167C8B]",
    dot: "bg-brand-cyan",
  },
  success: {
    badge: "border-status-success/30 bg-status-success-soft text-[#18774E]",
    dot: "bg-status-success",
  },
  warning: {
    badge: "border-status-warning/35 bg-status-warning-soft text-[#9E670B]",
    dot: "bg-status-warning",
  },
  error: {
    badge: "border-status-error/30 bg-status-error-soft text-[#B43333]",
    dot: "bg-status-error",
  },
  neutral: {
    badge: "border-border-subtle bg-surface-gray text-text-secondary",
    dot: "bg-text-muted",
  },
};

export const ROBOT_STATUS_TONE: Record<RobotStatus, StatusTone> = {
  Available: "cyan",
  Busy: "orange",
  Charging: "success",
  Offline: "neutral",
};

export const TASK_STATUS_TONE: Record<TaskStatus, StatusTone> = {
  Pending: "orange",
  Assigned: "cyan",
  "In Progress": "cyan",
  Completed: "success",
  Failed: "error",
};

export const TASK_PRIORITY_TONE: Record<TaskPriority, StatusTone> = {
  Low: "neutral",
  Medium: "cyan",
  High: "orange",
  Critical: "error",
};
