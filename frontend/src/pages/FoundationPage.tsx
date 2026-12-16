import { BackendStatusCard } from "../components/BackendStatusCard";
import { StatusBadge } from "../components/ui";
import { useHealthCheck } from "../hooks/useHealthCheck";

const FOUNDATION_MODULES = [
  {
    name: "Frontend Shell",
    detail: "React 19 + Vite + TypeScript + Tailwind CSS",
    state: "Configured",
  },
  {
    name: "Backend Service",
    detail: "Python FastAPI + Pydantic Settings + NumPy",
    state: "Configured",
  },
  {
    name: "2D Simulation Canvas",
    detail: "Warehouse grid & robot rendering",
    state: "Planned",
  },
  {
    name: "AI Planners & Swarm",
    detail: "A*, BFS, DFS, GA, PSO",
    state: "Planned",
  },
] as const;

export function FoundationPage() {
  const health = useHealthCheck();

  return (
    <div className="min-h-screen bg-surface-white text-text-main">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-12">
        <header className="flex flex-col gap-3 border-b border-border-subtle pb-8">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge label="PHASE 01 · FOUNDATION" tone="orange" />
            <span className="text-xs font-medium tracking-wide text-text-secondary">
              2D Intelligent Warehouse Simulation
            </span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-text-main sm:text-4xl">
            SwarmWare <span className="text-brand-orange">AI</span>
          </h1>
          <p className="text-base font-medium text-[#167C8B]">
            Think Together. Move Smarter.
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
            Core workspace foundation initialized. Each autonomous robot executes
            one delivery task at a time and automatically receives the next task
            upon completion.
          </p>
        </header>

        <main className="flex flex-col gap-6">
          <BackendStatusCard health={health} />

          <section
            aria-label="Foundation Module Status"
            className="rounded-xl border border-border-subtle bg-surface-white p-6 shadow-[var(--sw-shadow-sm)]"
          >
            <h2 className="text-sm font-semibold uppercase tracking-widest text-text-secondary">
              Architecture Readiness
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {FOUNDATION_MODULES.map((item) => (
                <div
                  key={item.name}
                  className="flex items-start justify-between gap-4 rounded-lg border border-border-subtle bg-surface-gray p-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-text-main">
                      {item.name}
                    </h3>
                    <p className="mt-1 text-xs text-text-secondary">
                      {item.detail}
                    </p>
                  </div>
                  <StatusBadge
                    label={item.state}
                    tone={item.state === "Configured" ? "success" : "cyan"}
                    showDot={false}
                  />
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
