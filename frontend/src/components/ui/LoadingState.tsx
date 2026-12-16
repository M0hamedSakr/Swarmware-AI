interface LoadingStateProps {
  label?: string;
}

export function LoadingState({ label = "Loading..." }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-lg border border-soft-cyan-border bg-soft-cyan/60 px-4 py-3 text-xs font-medium text-[#167C8B]"
    >
      <span
        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-cyan border-t-transparent"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}
