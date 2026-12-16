import type { ButtonHTMLAttributes, ReactNode } from "react";

interface BaseButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

const SHARED_BUTTON_BASE =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-white disabled:cursor-not-allowed disabled:opacity-50";

export function PrimaryButton({
  children,
  className = "",
  type = "button",
  ...props
}: BaseButtonProps) {
  return (
    <button
      type={type}
      className={`${SHARED_BUTTON_BASE} bg-brand-orange px-4 py-2 text-xs text-surface-white shadow-[var(--sw-shadow-xs)] hover:bg-brand-orange-hover focus-visible:ring-brand-orange ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  type = "button",
  ...props
}: BaseButtonProps) {
  return (
    <button
      type={type}
      className={`${SHARED_BUTTON_BASE} border border-brand-cyan bg-surface-white px-4 py-2 text-xs text-[#167C8B] hover:bg-soft-cyan focus-visible:ring-brand-cyan ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  children,
  className = "",
  type = "button",
  ...props
}: BaseButtonProps) {
  return (
    <button
      type={type}
      className={`${SHARED_BUTTON_BASE} border border-status-error/35 bg-status-error px-4 py-2 text-xs text-surface-white hover:bg-[#C94141] focus-visible:ring-status-error ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  label: string;
  variant?: "neutral" | "cyan" | "orange";
}

export function IconButton({
  children,
  label,
  variant = "neutral",
  className = "",
  type = "button",
  ...props
}: IconButtonProps) {
  const variantClasses =
    variant === "orange"
      ? "border-soft-orange-border bg-soft-orange text-brand-orange hover:border-brand-orange"
      : variant === "cyan"
        ? "border-soft-cyan-border bg-soft-cyan text-[#167C8B] hover:border-brand-cyan"
        : "border-border-subtle bg-surface-white text-text-secondary hover:border-brand-cyan hover:bg-soft-cyan/60 hover:text-text-main";

  return (
    <button
      type={type}
      aria-label={label}
      title={props.title ?? label}
      className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
