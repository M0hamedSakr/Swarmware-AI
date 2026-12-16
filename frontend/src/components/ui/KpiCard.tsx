import type { ComponentType } from "react";
import { CARD_VARIANT_CLASSES, type CardVariant } from "../../theme/tokens";

interface KpiCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon: ComponentType<{ className?: string }>;
  variant?: CardVariant;
  accent?: "orange" | "cyan" | "success" | "neutral";
}

const ACCENT_STYLES = {
  orange: {
    value: "text-brand-orange",
    iconBox: "border-soft-orange-border bg-soft-orange text-brand-orange",
    iconBoxOnSoft: "border-soft-orange-border bg-surface-white text-brand-orange",
  },
  cyan: {
    value: "text-[#167C8B]",
    iconBox: "border-soft-cyan-border bg-soft-cyan text-[#167C8B]",
    iconBoxOnSoft: "border-soft-cyan-border bg-surface-white text-brand-cyan",
  },
  success: {
    value: "text-status-success",
    iconBox: "border-status-success/25 bg-status-success-soft text-status-success",
    iconBoxOnSoft: "border-status-success/25 bg-surface-white text-status-success",
  },
  neutral: {
    value: "text-text-main",
    iconBox: "border-border-subtle bg-surface-gray text-text-main",
    iconBoxOnSoft: "border-border-subtle bg-surface-white text-text-main",
  },
} as const;

export function KpiCard({
  label,
  value,
  description,
  icon: Icon,
  variant = "white",
  accent = "orange",
}: KpiCardProps) {
  const accentStyle = ACCENT_STYLES[accent];
  const isSoftCard = variant === "soft-orange" || variant === "soft-cyan";
  const iconClasses = isSoftCard
    ? accentStyle.iconBoxOnSoft
    : accentStyle.iconBox;

  return (
    <div
      className={`rounded-lg p-4 transition-shadow duration-150 hover:shadow-[var(--sw-shadow-sm)] ${CARD_VARIANT_CLASSES[variant]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-text-secondary">{label}</p>
          <p
            className={`mt-2 font-mono text-2xl font-bold tracking-tight ${accentStyle.value}`}
          >
            {value}
          </p>
        </div>

        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${iconClasses}`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>

      {description && (
        <p className="mt-3 text-[11px] text-text-secondary">{description}</p>
      )}
    </div>
  );
}
