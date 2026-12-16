import { STATUS_TONE_CLASSES, type StatusTone } from "../../theme/tokens";

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  showDot?: boolean;
  pulseDot?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  tone = "neutral",
  showDot = true,
  pulseDot = false,
  className = "",
}: StatusBadgeProps) {
  const styles = STATUS_TONE_CLASSES[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${styles.badge} ${className}`}
    >
      {showDot && (
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot} ${
            pulseDot ? "animate-pulse" : ""
          }`}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  );
}
