import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";

type NotificationTone = "info" | "warning" | "success" | "error";

interface NotificationBannerProps {
  tone?: NotificationTone;
  title: string;
  description?: string;
  action?: ReactNode;
}

const TONE_MAP = {
  info: {
    container: "border-soft-cyan-border bg-soft-cyan text-text-main",
    iconColor: "text-[#167C8B]",
    Icon: Info,
  },
  warning: {
    container: "border-soft-orange-border bg-soft-orange text-text-main",
    iconColor: "text-brand-orange",
    Icon: AlertCircle,
  },
  success: {
    container:
      "border-status-success/30 bg-status-success-soft text-text-main",
    iconColor: "text-status-success",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-status-error/30 bg-status-error-soft text-text-main",
    iconColor: "text-status-error",
    Icon: AlertCircle,
  },
} as const;

export function NotificationBanner({
  tone = "info",
  title,
  description,
  action,
}: NotificationBannerProps) {
  const { container, iconColor, Icon } = TONE_MAP[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border px-4 py-3 ${container}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
        <div>
          <p className="text-xs font-semibold text-text-main">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
