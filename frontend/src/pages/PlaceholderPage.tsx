import { ArrowLeft, BarChart3, Construction } from "lucide-react";
import {
  EmptyState,
  PageContainer,
  SecondaryButton,
  StatusBadge,
} from "../components/ui";
import { CHART_SERIES_TOKENS } from "../theme/tokens";

interface PlaceholderPageProps {
  title: string;
  phaseTarget: string;
  description: string;
  plannedCapabilities: readonly string[];
  showChartPreview?: boolean;
  onReturnOverview: () => void;
}

export function PlaceholderPage({
  title,
  phaseTarget,
  description,
  plannedCapabilities,
  showChartPreview = false,
  onReturnOverview,
}: PlaceholderPageProps) {
  return (
    <PageContainer maxWidthClassName="max-w-4xl">
      <section className="rounded-xl border border-border-subtle bg-surface-white p-6 shadow-[var(--sw-shadow-sm)] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-soft-orange-border bg-soft-orange text-brand-orange">
              <Construction className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-orange">
                {phaseTarget} · Placeholder View
              </span>
              <h2 className="text-xl font-semibold text-text-main">{title}</h2>
            </div>
          </div>

          <StatusBadge label="Planned" tone="cyan" />
        </div>

        <p className="mt-4 text-sm leading-relaxed text-text-secondary">
          {description}
        </p>

        {showChartPreview && (
          <div className="mt-6 rounded-xl border border-border-subtle bg-surface-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-main">
                Chart Surface Ready (Awaiting Simulation Execution)
              </span>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: CHART_SERIES_TOKENS.primary }}
                  />
                  Primary Series
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: CHART_SERIES_TOKENS.secondary }}
                  />
                  Secondary Series
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: CHART_SERIES_TOKENS.completed }}
                  />
                  Completed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: CHART_SERIES_TOKENS.reference }}
                  />
                  Reference
                </span>
              </div>
            </div>

            <EmptyState
              icon={BarChart3}
              title="No Benchmark Data Yet"
              description="Charts render here automatically once A*, BFS, DFS, GA, or PSO simulation runs produce verified telemetry."
            />
          </div>
        )}

        <div className="mt-6 rounded-lg border border-border-subtle bg-surface-gray p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Planned Capabilities
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-text-main">
            {plannedCapabilities.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-cyan"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <span className="text-xs text-text-secondary">
            No simulated telemetry or unimplemented engines displayed.
          </span>
          <SecondaryButton onClick={onReturnOverview}>
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Overview
          </SecondaryButton>
        </div>
      </section>
    </PageContainer>
  );
}
