import { StatusBadge } from "../ui";

interface DemoBadgeProps {
  label?: string;
}

export function DemoBadge({ label = "DEMO DATA" }: DemoBadgeProps) {
  return (
    <StatusBadge
      label={label}
      tone="orange"
      className="font-mono text-[10px] tracking-wider uppercase"
    />
  );
}
