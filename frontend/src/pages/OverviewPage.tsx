import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cpu,
  Gauge,
  PackageCheck,
  Route,
  Sparkles,
  Timer,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { WarehousePreviewPanel } from "../components/dashboard/WarehousePreviewPanel";
import { PageContainer, PrimaryButton, SecondaryButton, StatusBadge } from "../components/ui";
import { fetchAnalytics, getScenarioId } from "../services/api";
import type { RobotPath, WarehouseGridData } from "../simulation";
import type {
  AlgorithmInfo,
  AnalyticsResponse,
  Robot,
  SimulationRunAnalytics,
  SimulationSnapshot,
  WarehouseTask,
} from "../types";

interface OverviewPageProps {
  robots: Robot[];
  tasks: WarehouseTask[];
  algorithms: AlgorithmInfo[];
  warehouseGrid: WarehouseGridData;
  simulationSession: SimulationSnapshot | null;
  onOpenWarehouseSimulation: () => void;
  onNavigateAlgorithms: () => void;
  onNavigateAnalytics: () => void;
}

const SHORT_ALGORITHM_DESCRIPTIONS: Record<string, string> = {
  bfs: "Finds a minimum-hop route across the uniform-cost warehouse grid.",
  dfs: "Explores aisle branches deeply for traversal and benchmark comparison.",
  astar: "Guides a shortest route with Manhattan distance as its heuristic.",
  ga: "Evolves robot-to-task assignments using route cost and workload balance.",
  pso: "Searches task assignments through particle-swarm optimization updates.",
};

const PATHFINDING_ORDER = ["bfs", "dfs", "astar"];
const ALLOCATION_ORDER = ["ga", "pso"];

function sortAlgorithms(algorithms: AlgorithmInfo[], ids: string[]) {
  const byId = new Map(algorithms.map((algorithm) => [algorithm.id.toLowerCase(), algorithm]));
  return ids.flatMap((id) => {
    const algorithm = byId.get(id);
    return algorithm ? [algorithm] : [];
  });
}

function statusTone(status: string): "success" | "warning" | "error" | "cyan" | "neutral" {
  if (status === "RUNNING") return "success";
  if (status === "PAUSED") return "warning";
  if (status === "STALLED") return "error";
  if (status === "COMPLETED") return "cyan";
  return "neutral";
}

function getCurrentRun(
  analytics: AnalyticsResponse | null,
  session: SimulationSnapshot | null,
  scenarioId: string,
): SimulationRunAnalytics | null {
  if (session) {
    return analytics?.current_runs.find((run) => run.run_id === session.run_id)
      ?? session.analytics;
  }

  return analytics?.current_runs
    .filter((run) => run.scenario_id === scenarioId)
    .sort((left, right) => right.started_at.localeCompare(left.started_at))[0]
    ?? null;
}

function OperationValue({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: typeof Bot;
  accent: "orange" | "cyan" | "neutral";
}) {
  const accentClass = accent === "orange"
    ? "bg-soft-orange text-[#B85200]"
    : accent === "cyan"
      ? "bg-soft-cyan text-[#167C8B]"
      : "bg-surface-gray text-text-secondary";

  return (
    <div className="min-w-0 border-b border-border-subtle px-3 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 lg:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accentClass}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-text-muted">{label}</p>
          <p className="mt-0.5 truncate font-mono text-lg font-bold leading-tight text-text-main">{value}</p>
        </div>
      </div>
    </div>
  );
}

function AlgorithmRow({
  algorithm,
  onOpen,
  allocation = false,
}: {
  algorithm: AlgorithmInfo;
  onOpen: () => void;
  allocation?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full min-w-0 items-center gap-3 rounded-xl border border-border-subtle bg-white px-3.5 py-3 text-left transition hover:border-soft-cyan-border hover:bg-surface-gray focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan"
      aria-label={`Open AI Algorithms for ${algorithm.name}`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${allocation ? "border-soft-orange-border bg-soft-orange text-[#B85200]" : "border-soft-cyan-border bg-soft-cyan text-[#167C8B]"}`}>
        {allocation
          ? <PackageCheck className="h-4 w-4" aria-hidden="true" />
          : <Route className="h-4 w-4" aria-hidden="true" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-sm font-semibold text-text-main">{algorithm.name}</span>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-status-success">{algorithm.status}</span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-text-secondary">
          {SHORT_ALGORITHM_DESCRIPTIONS[algorithm.id.toLowerCase()] ?? algorithm.description}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-cyan" aria-hidden="true" />
    </button>
  );
}

function PerformanceMetric({
  label,
  value,
  detail,
  icon: Icon,
  ratio,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Gauge;
  ratio?: number | null;
  accent: "orange" | "cyan";
}) {
  const barColor = accent === "orange" ? "bg-brand-orange" : "bg-brand-cyan";
  const iconColor = accent === "orange" ? "text-brand-orange" : "text-[#167C8B]";

  return (
    <div className="min-w-0 rounded-xl border border-border-subtle bg-surface-gray/70 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">{label}</span>
        <Icon className={`h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      </div>
      <p className="mt-2 truncate font-mono text-2xl font-bold tracking-tight text-text-main">{value}</p>
      {ratio != null && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-border-subtle"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(1, Math.max(0, ratio)) * 100)}
        >
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }} />
        </div>
      )}
      <p className="mt-2 min-h-8 text-[11px] leading-relaxed text-text-muted">{detail}</p>
    </div>
  );
}

export function OverviewPage({
  robots,
  tasks,
  algorithms,
  warehouseGrid,
  simulationSession,
  onOpenWarehouseSimulation,
  onNavigateAlgorithms,
  onNavigateAnalytics,
}: OverviewPageProps) {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [analyticsUnavailable, setAnalyticsUnavailable] = useState(false);

  useEffect(() => {
    let mounted = true;
    let timer: number | undefined;
    const refresh = async () => {
      try {
        const response = await fetchAnalytics();
        if (!mounted) return;
        setAnalytics(response);
        setAnalyticsUnavailable(false);
      } catch {
        if (mounted) setAnalyticsUnavailable(true);
      } finally {
        if (mounted) timer = window.setTimeout(() => void refresh(), 5000);
      }
    };

    void refresh();
    return () => {
      mounted = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  const scenarioId = useMemo(() => getScenarioId(warehouseGrid, tasks), [warehouseGrid, tasks]);
  const currentRun = getCurrentRun(analytics, simulationSession, scenarioId);
  const livePaths = useMemo<RobotPath[]>(() => {
    if (!simulationSession) return [];
    return simulationSession.robots.flatMap((robot, index) => (
      robot.planned_path.length > 1
        ? [{
            robotId: robot.robot_id,
            points: robot.planned_path,
            color: index % 2 === 0 ? "#38C6D8" : "#FF851B",
          }]
        : []
    ));
  }, [simulationSession]);

  const pathfindingAlgorithms = sortAlgorithms(
    algorithms.filter((algorithm) => algorithm.category === "Pathfinding"),
    PATHFINDING_ORDER,
  );
  const allocationAlgorithms = sortAlgorithms(
    algorithms.filter((algorithm) => algorithm.category === "Swarm Optimization"),
    ALLOCATION_ORDER,
  );
  const completedTasks = tasks.filter((task) => task.status === "Completed").length;
  const pendingTasks = tasks.filter((task) => task.status === "Pending").length;
  const availableRobots = robots.filter((robot) => robot.status === "Available").length;
  const activeRobots = robots.filter((robot) => robot.status === "Busy").length;
  const simulationStatus = simulationSession?.status ?? "READY";
  const completionRate = currentRun?.completion_rate
    ?? (tasks.length ? completedTasks / tasks.length : null);
  const activityItems = useMemo(() => {
    if (simulationSession) {
      const messages = simulationSession.event_log.length
        ? simulationSession.event_log
        : simulationSession.events;
      if (messages.length) {
        return [...messages].reverse().slice(0, 6).map((message, index) => ({
          id: `session-${simulationSession.tick}-${index}`,
          label: message,
          meta: `TICK ${simulationSession.tick}`,
        }));
      }
    }
    return (currentRun?.events ?? []).slice(-6).reverse().map((event, index) => ({
      id: `run-${event.tick}-${event.kind}-${index}`,
      label: event.message,
      meta: `TICK ${event.tick} · ${event.kind.replaceAll("_", " ").toUpperCase()}`,
    }));
  }, [currentRun, simulationSession]);

  return (
    <PageContainer>
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-white shadow-[var(--sw-shadow-sm)]">
        <div className="grid min-w-0 grid-cols-1 gap-4 p-4 sm:p-5 xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] xl:gap-5 xl:p-6">
          <div className="flex min-w-0 flex-col justify-between px-1 py-2 sm:px-2 sm:py-3">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-soft-cyan-border bg-soft-cyan/60 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#167C8B]">
                <span className={`h-1.5 w-1.5 rounded-full ${simulationSession?.status === "RUNNING" ? "animate-pulse bg-status-success" : "bg-brand-cyan"}`} aria-hidden="true" />
                Autonomous Warehouse · Mission Control
              </div>
              <h1 className="mt-5 max-w-xl text-4xl font-bold leading-[1.06] tracking-tight text-text-main sm:text-5xl 2xl:text-[3.5rem]">
                Intelligence <span className="text-brand-orange">in Motion.</span>
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-text-secondary sm:text-base sm:leading-7">
                An intelligent multi-robot warehouse simulation platform powered by search algorithms, swarm optimization, and autonomous coordination.
              </p>
            </div>

            <div className="mt-6">
              <div className="flex flex-col gap-2.5 sm:flex-row xl:flex-col 2xl:flex-row">
                <PrimaryButton onClick={onOpenWarehouseSimulation} className="justify-center px-4 py-2.5">
                  Open Warehouse Simulation
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </PrimaryButton>
                <SecondaryButton onClick={onNavigateAlgorithms} className="justify-center px-4 py-2.5">
                  Explore AI Algorithms
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                </SecondaryButton>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-subtle pt-4 text-[11px] text-text-muted">
                <span className="inline-flex items-center gap-1.5"><Route className="h-3.5 w-3.5 text-brand-cyan" />Search-based routing</span>
                <span className="inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5 text-brand-orange" />Swarm task allocation</span>
              </div>
            </div>
          </div>

          <WarehousePreviewPanel
            grid={warehouseGrid}
            paths={livePaths}
            simulationStatus={simulationSession?.status ?? null}
            onOpenEditor={onOpenWarehouseSimulation}
          />
        </div>
      </section>

      <section aria-label="Live operations" className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-white shadow-[var(--sw-shadow-xs)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-brand-cyan" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-text-main">Live Operations</h2>
          </div>
          <StatusBadge
            label={simulationStatus}
            tone={statusTone(simulationStatus)}
            pulseDot={simulationSession?.status === "RUNNING"}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          <OperationValue label="Total Robots" value={robots.length} icon={Bot} accent="cyan" />
          <OperationValue label="Available" value={availableRobots} icon={CheckCircle2} accent="cyan" />
          <OperationValue label="Active Robots" value={activeRobots} icon={Activity} accent="orange" />
          <OperationValue label="Completed Tasks" value={completedTasks} icon={PackageCheck} accent="cyan" />
          <OperationValue label="Pending Tasks" value={pendingTasks} icon={Clock3} accent="orange" />
          <OperationValue
            label="Simulation Status"
            value={simulationStatus}
            icon={Gauge}
            accent={simulationSession?.status === "RUNNING" ? "cyan" : "neutral"}
          />
        </div>
      </section>

      <section aria-label="AI Command Center" className="rounded-2xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-sm)] sm:p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-orange">Planning systems</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-text-main">AI Command Center</h2>
            <p className="mt-1 text-xs text-text-secondary">Route search moves each robot; swarm optimization decides which robot handles queued work.</p>
          </div>
          <button type="button" onClick={onNavigateAlgorithms} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#167C8B] transition hover:bg-soft-cyan/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan">
            Open algorithm catalog <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-soft-cyan-border/70 bg-soft-cyan/25 p-3.5 sm:p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#167C8B] shadow-[var(--sw-shadow-xs)]"><Route className="h-4 w-4" aria-hidden="true" /></span>
                <div>
                  <h3 className="text-sm font-bold text-text-main">Pathfinding Intelligence</h3>
                  <p className="text-[10px] text-text-secondary">Per-robot route planning</p>
                </div>
              </div>
              <span className="hidden rounded-md border border-soft-cyan-border bg-white px-2 py-1 font-mono text-[9px] font-semibold text-[#167C8B] sm:inline-flex">{pathfindingAlgorithms.length} SEARCH METHODS</span>
            </div>
            <div className="space-y-2">
              {pathfindingAlgorithms.map((algorithm) => <AlgorithmRow key={algorithm.id} algorithm={algorithm} onOpen={onNavigateAlgorithms} />)}
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-soft-orange-border/70 bg-soft-orange/25 p-3.5 sm:p-4">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#B85200] shadow-[var(--sw-shadow-xs)]"><PackageCheck className="h-4 w-4" aria-hidden="true" /></span>
                <div>
                  <h3 className="text-sm font-bold text-text-main">Task Allocation Intelligence</h3>
                  <p className="text-[10px] text-text-secondary">Fleet-wide assignment optimization</p>
                </div>
              </div>
              <span className="hidden rounded-md border border-soft-orange-border bg-white px-2 py-1 font-mono text-[9px] font-semibold text-[#B85200] sm:inline-flex">{allocationAlgorithms.length} OPTIMIZERS</span>
            </div>
            <div className="space-y-2">
              {allocationAlgorithms.map((algorithm) => <AlgorithmRow key={algorithm.id} algorithm={algorithm} allocation onOpen={onNavigateAlgorithms} />)}
            </div>
            <p className="mt-3 rounded-lg border border-white/80 bg-white/70 px-3 py-2 text-[10px] leading-relaxed text-text-secondary">
              Allocation recommends task assignments. The simulation handles robot movement and collision coordination.
            </p>
          </div>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-12">
        <section aria-label="Operational Activity" className="min-w-0 rounded-2xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-sm)] sm:p-5 xl:col-span-5">
          <div className="flex items-start justify-between gap-3 border-b border-border-subtle pb-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-orange">Event stream</p>
              <h2 className="mt-1 text-base font-bold text-text-main">Operational Activity</h2>
              <p className="mt-1 text-xs text-text-secondary">Latest events recorded by the simulation.</p>
            </div>
            {simulationSession && <span className="shrink-0 font-mono text-[10px] text-text-muted">TICK {simulationSession.tick}</span>}
          </div>
          {activityItems.length ? (
            <ol className="mt-3 space-y-1">
              {activityItems.map((event, index) => (
                <li key={event.id} className="relative flex gap-3 rounded-lg px-2.5 py-2.5 transition hover:bg-surface-gray">
                  <span className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-soft-cyan-border bg-soft-cyan text-[#167C8B]">
                    <span className={`h-1.5 w-1.5 rounded-full ${index === 0 ? "bg-brand-orange" : "bg-brand-cyan"}`} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-xs font-medium leading-relaxed text-text-main">{event.label}</span>
                    <span className="mt-1 block font-mono text-[9px] uppercase tracking-wide text-text-muted">{event.meta}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-border-subtle bg-surface-gray/70 px-4 py-8 text-center">
              <Activity className="mx-auto h-5 w-5 text-text-muted" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-text-main">No simulation events recorded</p>
              <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-text-secondary">Start or step a warehouse run to see robot assignments, pickups, deliveries, and coordination events here.</p>
            </div>
          )}
        </section>

        <section aria-label="Performance Snapshot" className="min-w-0 rounded-2xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-sm)] sm:p-5 xl:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-cyan">Measured run metrics</p>
              <h2 className="mt-1 text-base font-bold text-text-main">Performance Snapshot</h2>
              <p className="mt-1 text-xs text-text-secondary">Values come from this warehouse scenario's recorded run.</p>
            </div>
            <button type="button" onClick={onNavigateAnalytics} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-main transition hover:border-soft-cyan-border hover:bg-soft-cyan/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan">
              Full Analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            <PerformanceMetric
              label="Task completion rate"
              value={completionRate == null ? "—" : `${(completionRate * 100).toFixed(1)}%`}
              detail={currentRun ? `${currentRun.completed_tasks} of ${currentRun.task_total} tasks delivered in recorded run.` : tasks.length ? `${completedTasks} of ${tasks.length} tasks currently completed.` : "No tasks available for a completion rate."}
              icon={CheckCircle2}
              ratio={completionRate}
              accent="cyan"
            />
            <PerformanceMetric
              label="Robot utilization"
              value={currentRun ? `${(currentRun.fleet_utilization * 100).toFixed(1)}%` : "—"}
              detail={currentRun ? "Busy robot ticks divided by online robot ticks." : "Run the fleet to record utilization."}
              icon={Gauge}
              ratio={currentRun?.fleet_utilization}
              accent="orange"
            />
            <PerformanceMetric
              label="Distance traveled"
              value={currentRun ? `${currentRun.distance_travelled.toLocaleString()} cells` : "—"}
              detail={currentRun ? "Measured robot cell moves in the recorded run." : "No run distance has been recorded."}
              icon={Route}
              accent="cyan"
            />
            <PerformanceMetric
              label="Average task time"
              value={currentRun?.average_task_completion_seconds == null ? "—" : `${currentRun.average_task_completion_seconds.toFixed(2)} s`}
              detail={currentRun?.average_task_completion_seconds == null ? "Available after tasks are completed in a run." : "Measured from task assignment through delivery."}
              icon={Timer}
              accent="orange"
            />
          </div>
          {analyticsUnavailable && (
            <p role="status" className="mt-3 text-[10px] text-text-muted">
              Analytics service is unavailable. Recorded values from the current simulation are shown when available.
            </p>
          )}
          {!currentRun && !analyticsUnavailable && (
            <p className="mt-3 text-[10px] text-text-muted">Distance, utilization, and task timing appear after a simulation run records measurements.</p>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
