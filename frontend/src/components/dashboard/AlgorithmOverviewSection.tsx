import { Cpu } from "lucide-react";
import type { AlgorithmInfo } from "../../types";
import { StatusBadge } from "../ui";

interface AlgorithmOverviewSectionProps {
  algorithms: AlgorithmInfo[];
}

export function AlgorithmOverviewSection({
  algorithms,
}: AlgorithmOverviewSectionProps) {
  return (
    <section aria-label="AI Algorithms Overview">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-text-secondary">
            AI Algorithms
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Search planners route robots; optimization planners allocate queued tasks.
          </p>
        </div>
        <StatusBadge
          label={`${algorithms.length} Planners Listed`}
          tone="cyan"
          showDot={false}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {algorithms.map((algo) => {
          const isSwarm = algo.category === "Swarm Optimization";
          return (
            <article
              key={algo.id}
              className="flex flex-col justify-between rounded-xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-xs)] transition-shadow duration-150 hover:border-soft-cyan-border hover:shadow-[var(--sw-shadow-sm)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        isSwarm
                          ? "border-soft-orange-border bg-soft-orange text-brand-orange"
                          : "border-soft-cyan-border bg-soft-cyan text-[#167C8B]"
                      }`}
                    >
                      <Cpu className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-text-main">
                        {algo.name}
                      </h3>
                      <p
                        className={`text-[11px] font-semibold ${
                          isSwarm ? "text-brand-orange" : "text-[#167C8B]"
                        }`}
                      >
                        {algo.category}
                      </p>
                    </div>
                  </div>

                  <StatusBadge
                    label={algo.status}
                    tone="neutral"
                    showDot={false}
                    className="uppercase"
                  />
                </div>

                <p className="mt-3 text-xs leading-relaxed text-text-secondary">
                  {algo.description}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-2.5 text-[11px] text-text-secondary">
                <span>Implementation status</span>
                <span className="font-mono font-semibold text-text-main">
                  {algo.status}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
