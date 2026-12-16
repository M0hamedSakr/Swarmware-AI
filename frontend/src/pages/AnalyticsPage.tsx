import {
  Activity, AlertTriangle, Bot, CheckCircle2, Clock3, Download, Gauge,
  Route, ShieldCheck, Timer, Truck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageContainer, SectionHeader, StatusBadge } from "../components/ui";
import { TaskAllocationOptimizer } from "../components/analytics/TaskAllocationOptimizer";
import { ApiClientError, comparePathfinding, downloadAnalyticsCsv, fetchAnalytics, getScenarioId } from "../services/api";
import type { AnalyticsResponse, PathfindingComparisonRecord, SimulationSnapshot, SimulationRunAnalytics } from "../types";
import type { WarehouseTask } from "../types";
import { type SimulationMetrics, type WarehouseGridData } from "../simulation";

interface AnalyticsPageProps {
  grid: WarehouseGridData;
  tasks: WarehouseTask[];
  metrics: SimulationMetrics;
  simulationSession: SimulationSnapshot | null;
}

function MetricCard({ label, value, detail, icon: Icon }: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-xs)]">
      <div className="flex items-center justify-between gap-2 text-text-secondary">
        <span className="text-[10px] font-semibold uppercase tracking-wider">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-brand-cyan" aria-hidden="true" />
      </div>
      <div className="mt-3 truncate font-mono text-2xl font-bold text-text-main">{value}</div>
      <div className="mt-1 text-[11px] text-text-secondary">{detail}</div>
    </article>
  );
}

function SectionCard({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-text-main">{title}</h2>
        {detail && <p className="mt-1 text-xs leading-relaxed text-text-secondary">{detail}</p>}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-border-subtle bg-surface-gray px-4 py-6 text-center text-xs text-text-muted">{children}</div>;
}

function ProgressBars({ rows, valueLabel, format = (value: number) => `${value}` }: {
  rows: { label: string; value: number; color?: string }[];
  valueLabel: string;
  format?: (value: number) => string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  if (!rows.length) return <Empty>{valueLabel}</Empty>;
  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[minmax(72px,1fr)_2fr_auto] items-center gap-3 text-xs">
          <span className="truncate font-medium text-text-secondary">{row.label}</span>
          <div className="h-2 overflow-hidden rounded-full bg-surface-gray" aria-label={`${row.label} ${format(row.value)}`}>
            <div className={`h-full rounded-full ${row.color ?? "bg-brand-cyan"}`} style={{ width: `${Math.max(0, row.value / max * 100)}%` }} />
          </div>
          <span className="min-w-12 text-right font-mono text-text-main">{format(row.value)}</span>
        </div>
      ))}
    </div>
  );
}

function TimelineChart({ run }: { run: SimulationRunAnalytics }) {
  const points = run.timeline;
  if (!points.length || run.tick === 0) return <Empty>Step the simulation to record a timeline.</Empty>;
  const max = Math.max(1, ...points.map((point) => point.completed_tasks));
  const width = 600;
  const height = 170;
  const chartPoints = points.map((point, index) => {
    const x = points.length === 1 ? width / 2 : 12 + (index / (points.length - 1)) * (width - 24);
    const y = height - 18 - (point.completed_tasks / max) * (height - 42);
    return `${x},${y}`;
  }).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full" role="img" aria-label="Completed task count over simulation time">
        <line x1="12" y1={height - 18} x2={width - 12} y2={height - 18} stroke="currentColor" className="text-border-subtle" />
        <polyline points={chartPoints} fill="none" stroke="var(--sw-brand-cyan, #0891b2)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => {
          const x = points.length === 1 ? width / 2 : 12 + (index / (points.length - 1)) * (width - 24);
          const y = height - 18 - (point.completed_tasks / max) * (height - 42);
          return <circle key={point.tick} cx={x} cy={y} r="2.5" fill="var(--sw-brand-orange, #f97316)" />;
        })}
      </svg>
      <div className="flex justify-between text-[10px] text-text-muted"><span>0 s</span><span>{run.simulation_time_seconds.toFixed(1)} s · {run.completed_tasks} delivered</span></div>
    </div>
  );
}

function ComparisonRows({ record }: { record: PathfindingComparisonRecord }) {
  const maxExpanded = Math.max(1, ...record.results.map((result) => result.expanded_count));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-secondary">
        <span>Scenario <code className="font-mono text-text-main">{record.scenario_id}</code></span>
        <span>Start ({record.start.row}, {record.start.col})</span>
        <span>Goal ({record.goal.row}, {record.goal.col})</span>
      </div>
      <div className="space-y-3">
        {record.results.map((result) => (
          <div key={result.algorithm} className="grid grid-cols-[42px_1fr_74px] items-center gap-3 text-xs">
            <span className="font-bold uppercase text-text-main">{result.algorithm === "astar" ? "A*" : result.algorithm}</span>
            <div className="h-2 overflow-hidden rounded-full bg-surface-gray" title={`${result.expanded_count} expanded nodes`}>
              <div className="h-full rounded-full bg-brand-cyan" style={{ width: `${result.expanded_count / maxExpanded * 100}%` }} />
            </div>
            <span className="text-right font-mono text-text-secondary">{result.expanded_count} nodes</span>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[500px] text-left text-xs">
          <thead><tr className="border-b border-border-subtle text-[10px] uppercase tracking-wide text-text-muted"><th className="px-2 py-2">Algorithm</th><th className="px-2 py-2">Path</th><th className="px-2 py-2">Moves</th><th className="px-2 py-2">Visited</th><th className="px-2 py-2">Expanded</th><th className="px-2 py-2">Time</th></tr></thead>
          <tbody>{record.results.map((result) => <tr key={result.algorithm} className="border-b border-border-subtle last:border-0">
            <td className="px-2 py-2 font-semibold uppercase">{result.algorithm === "astar" ? "A*" : result.algorithm}</td>
            <td className="px-2 py-2">{result.success ? "Found" : "No path"}</td>
            <td className="px-2 py-2 font-mono">{result.success ? result.path_length : "—"}</td>
            <td className="px-2 py-2 font-mono">{result.visited_count}</td>
            <td className="px-2 py-2 font-mono">{result.expanded_count}</td>
            <td className="px-2 py-2 font-mono">{result.execution_time_ms.toFixed(3)} ms</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-[10px] text-text-muted">All three searches use the same blocked cells, start, and goal. Execution time is one observed backend run and can vary between runs.</p>
    </div>
  );
}

function FitnessHistoryComparison({ ga, pso }: {
  ga: { fitness_history: number[] };
  pso: { fitness_history: number[] };
}) {
  const values = [...ga.fitness_history, ...pso.fitness_history];
  if (!values.length) return <Empty>Neither optimizer returned fitness history samples.</Empty>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  const points = (history: number[]) => history.map((value, index) => {
    const x = history.length < 2 ? 300 : 8 + index / (history.length - 1) * 584;
    const y = 128 - (value - min) / spread * 108;
    return `${x},${y}`;
  }).join(" ");
  return (
    <div className="rounded-lg border border-border-subtle p-3">
      <div className="flex flex-wrap justify-between gap-2 text-[11px] text-text-secondary"><span>Fitness convergence · lower is better</span><span><b className="text-brand-cyan">GA</b> and <b className="text-brand-orange">PSO</b></span></div>
      <svg viewBox="0 0 600 142" className="mt-2 h-36 w-full" role="img" aria-label="Recorded GA and PSO fitness convergence">
        <line x1="8" y1="130" x2="592" y2="130" stroke="currentColor" className="text-border-subtle" />
        {ga.fitness_history.length > 0 && <polyline points={points(ga.fitness_history)} fill="none" stroke="var(--sw-brand-cyan, #0891b2)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        {pso.fitness_history.length > 0 && <polyline points={points(pso.fitness_history)} fill="none" stroke="var(--sw-brand-orange, #f97316)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <div className="flex justify-between text-[10px] text-text-muted"><span>Initial</span><span>Final samples: GA {ga.fitness_history.length} · PSO {pso.fitness_history.length}</span></div>
    </div>
  );
}

export function AnalyticsPage({ grid, tasks, metrics, simulationSession }: AnalyticsPageProps) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pathComparison, setPathComparison] = useState<PathfindingComparisonRecord | null>(null);
  const [pathBusy, setPathBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const scenarioId = useMemo(() => getScenarioId(grid, tasks), [grid, tasks]);

  const refreshAnalytics = useCallback(async () => {
    try {
      setData(await fetchAnalytics());
      setLoadError(null);
    } catch (cause) {
      setLoadError(cause instanceof ApiClientError ? cause.message : cause instanceof Error ? cause.message : "Could not load analytics.");
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void refreshAnalytics(), 0);
    const interval = window.setInterval(() => void refreshAnalytics(), 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [refreshAnalytics]);

  const currentRun = (simulationSession
    ? data?.current_runs.find((run) => run.run_id === simulationSession.run_id) ?? simulationSession.analytics
    : data?.current_runs
      .filter((run) => run.scenario_id === scenarioId)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))[0]) ?? null;
  const taskCounts = useMemo(() => ({
    completed: tasks.filter((task) => task.status === "Completed").length,
    pending: tasks.filter((task) => task.status === "Pending").length,
    active: tasks.filter((task) => task.status === "Assigned" || task.status === "In Progress").length,
    failed: tasks.filter((task) => task.status === "Failed").length,
  }), [tasks]);
  const robotCounts = useMemo(() => ({
    available: grid.robots.filter((robot) => robot.status === "AVAILABLE").length,
    busy: grid.robots.filter((robot) => robot.status === "BUSY").length,
  }), [grid.robots]);

  const taskDistribution = [
    { label: "Completed", value: currentRun?.completed_tasks ?? taskCounts.completed, color: "bg-emerald-500" },
    { label: "Active", value: currentRun?.active_tasks ?? taskCounts.active, color: "bg-cyan-500" },
    { label: "Pending", value: currentRun?.pending_tasks ?? taskCounts.pending, color: "bg-orange-400" },
    { label: "Failed", value: currentRun?.failed_tasks ?? taskCounts.failed, color: "bg-red-500" },
  ];

  const pathPair = useMemo(() => {
    const targetTask = tasks.find((task) => task.status === "In Progress")
      ?? tasks.find((task) => task.status === "Assigned")
      ?? tasks.find((task) => task.status === "Pending");
    if (!targetTask) return null;
    const robot = targetTask.assignedRobotId
      ? grid.robots.find((item) => item.id === targetTask.assignedRobotId)
      : grid.robots.find((item) => item.status !== "OFFLINE");
    const start = robot ? { row: robot.row, col: robot.col } : null;
    const goalId = targetTask.status === "In Progress" ? targetTask.dropOffLocation : targetTask.pickupLocation;
    const goalPoint = targetTask.status === "In Progress"
      ? grid.dropoffPoints.find((point) => point.id === goalId)
      : grid.pickupPoints.find((point) => point.id === goalId);
    return start && goalPoint ? { start, goal: { row: goalPoint.row, col: goalPoint.col } } : null;
  }, [grid, tasks]);

  const runPathComparison = async () => {
    if (!pathPair) return;
    setPathBusy(true);
    setActionError(null);
    try {
      setPathComparison(await comparePathfinding(grid, pathPair.start, pathPair.goal, scenarioId));
      await refreshAnalytics();
    } catch (cause) {
      setActionError(cause instanceof ApiClientError ? cause.message : cause instanceof Error ? cause.message : "Pathfinding comparison failed.");
    } finally {
      setPathBusy(false);
    }
  };

  const exportCsv = async () => {
    setCsvBusy(true);
    setActionError(null);
    try {
      const blob = await downloadAnalyticsCsv();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "swarmware-analytics.csv";
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "CSV export failed.");
    } finally {
      setCsvBusy(false);
    }
  };

  const recentPathComparison = pathComparison ?? data?.pathfinding_comparisons
    .filter((record) => record.scenario_id === scenarioId)
    .at(-1) ?? null;
  const robotAnalytics = currentRun?.robots ?? [];
  const longestWaits = robotAnalytics
    .map((robot) => [robot.robot_id, robot.waiting_seconds] as const)
    .filter(([, seconds]) => seconds > 0)
    .sort((a, b) => b[1] - a[1]);
  const recentEvents = (currentRun?.events ?? [])
    .filter((event) => ["waiting", "blocked", "path_recalculation", "completion"].includes(event.kind))
    .slice(-12)
    .reverse();
  const recentRuns = [...(data?.historical_runs ?? []), ...(data?.current_runs ?? [])]
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
  const allComparisons = data?.allocation_comparisons ?? [];
  const latestAllocation = allComparisons.filter((record) => record.scenario_id === scenarioId).at(-1);
  const kpis: { label: string; value: string | number; detail: string; icon: LucideIcon }[] = [
    { label: "Total robots", value: currentRun?.robot_count ?? grid.robots.length, detail: `${currentRun?.available_robots ?? robotCounts.available} available · ${currentRun?.busy_robots ?? robotCounts.busy} busy`, icon: Bot },
    { label: "Completed tasks", value: currentRun?.completed_tasks ?? taskCounts.completed, detail: `${currentRun?.task_total ?? tasks.length} total tasks in current input`, icon: CheckCircle2 },
    { label: "Pending tasks", value: currentRun?.pending_tasks ?? taskCounts.pending, detail: `${currentRun?.active_tasks ?? taskCounts.active} assigned or in progress`, icon: Activity },
    { label: "Failed tasks", value: currentRun?.failed_tasks ?? taskCounts.failed, detail: "Explicit Failed status only", icon: AlertTriangle },
    { label: "Distance traveled", value: currentRun ? `${currentRun.distance_travelled} cells` : "—", detail: "Measured robot cell moves", icon: Route },
    { label: "Avg task time", value: currentRun?.average_task_completion_seconds == null ? "—" : `${currentRun.average_task_completion_seconds.toFixed(2)} s`, detail: "Tasks timed from assignment to delivery", icon: Timer },
    { label: "Simulation time", value: currentRun ? `${currentRun.simulation_time_seconds.toFixed(1)} s` : "—", detail: "Ticks × configured step interval", icon: Clock3 },
    { label: "Fleet utilization", value: currentRun ? `${(currentRun.fleet_utilization * 100).toFixed(1)}%` : "—", detail: "Busy robot ticks / online robot ticks", icon: Gauge },
    { label: "Completion rate", value: currentRun ? `${(currentRun.completion_rate * 100).toFixed(1)}%` : (tasks.length ? `${(taskCounts.completed / tasks.length * 100).toFixed(1)}%` : "—"), detail: "Completed / tasks in current input", icon: CheckCircle2 },
    { label: "Prevented collisions", value: currentRun?.prevented_collisions ?? "—", detail: "Conflicting moves safely held", icon: ShieldCheck },
    { label: "Waiting time", value: currentRun ? `${currentRun.waiting_seconds.toFixed(1)} s` : "—", detail: "Accumulated robot waiting time", icon: Clock3 },
    { label: "Avg efficiency", value: currentRun ? currentRun.average_efficiency.toFixed(2) : "—", detail: "Deliveries per 100 busy robot ticks", icon: Truck },
  ];

  const summary = currentRun
    ? `${currentRun.status === "COMPLETED" ? "Completed" : "Recorded"} ${currentRun.completed_tasks} of ${currentRun.task_total} tasks in ${currentRun.simulation_time_seconds.toFixed(1)} simulated seconds, covering ${currentRun.distance_travelled} grid cells. ${longestWaits[0] ? `${longestWaits[0][0]} accumulated the most waiting (${longestWaits[0][1].toFixed(1)} s).` : "No robot waiting time was recorded."}`
    : "No recorded simulation run matches this input yet. Start or step a simulation to collect timing, utilization, distance, and event metrics.";

  return (
    <PageContainer>
      <section className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <SectionHeader
            eyebrow="Measured warehouse activity"
            title="Simulation Analytics"
            subtitle="Current run measurements, recorded comparisons, robot performance, and historical run summaries."
            badge={<StatusBadge label={currentRun ? currentRun.status : "NO RUN"} tone={currentRun ? "cyan" : "neutral"} />}
          />
          <button type="button" onClick={exportCsv} disabled={csvBusy} className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs font-semibold text-text-main hover:bg-surface-gray disabled:opacity-60">
            <Download className="h-3.5 w-3.5" />{csvBusy ? "Preparing CSV…" : "Export CSV"}
          </button>
        </div>
        <p className="mt-2 break-all text-[10px] text-text-muted">Current input scenario: <code className="font-mono">{scenarioId}</code></p>
        <p className="mt-3 rounded-lg bg-surface-gray px-3 py-2.5 text-xs leading-relaxed text-text-secondary">{summary}</p>
        {loadError && <p role="status" className="mt-3 text-xs text-amber-700">Analytics service unavailable: {loadError}. Values that require recorded measurements are shown as —.</p>}
        {actionError && <p role="alert" className="mt-3 text-xs text-red-700">{actionError}</p>}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((metric) => <MetricCard key={metric.label} {...metric} />)}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title="Completed tasks over time" detail={currentRun ? `Run ${currentRun.run_id.slice(0, 8)} · scenario ${currentRun.scenario_id}` : "No matching run timeline has been recorded."}>
          {currentRun ? <TimelineChart run={currentRun} /> : <Empty>Start a simulation to record the completion timeline.</Empty>}
        </SectionCard>
        <SectionCard title="Task distribution" detail="Counts are from the current task state or the selected run snapshot.">
          <ProgressBars rows={taskDistribution} valueLabel="No tasks in this warehouse." />
        </SectionCard>
      </div>

      <SectionCard title="Robot performance and ranking" detail="Rank order uses deliveries descending, then blocked attempts, waiting time, distance, and robot ID. Task time averages include only deliveries measured from an assignment recorded during that run.">
        {robotAnalytics.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead><tr className="border-b border-border-subtle text-[10px] uppercase tracking-wide text-text-muted"><th className="px-3 py-2.5">Rank</th><th className="px-3 py-2.5">Robot</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Tasks</th><th className="px-3 py-2.5">Distance</th><th className="px-3 py-2.5">Avg task</th><th className="px-3 py-2.5">Waiting</th><th className="px-3 py-2.5">Blocked</th><th className="px-3 py-2.5">Utilization</th></tr></thead>
            <tbody>{robotAnalytics.map((robot) => <tr key={robot.robot_id} className="border-b border-border-subtle last:border-0">
              <td className="px-3 py-3 font-mono font-bold">#{robot.rank}</td><td className="px-3 py-3 font-semibold">{robot.robot_id}</td><td className="px-3 py-3">{robot.status}</td><td className="px-3 py-3 font-mono">{robot.completed_tasks}</td><td className="px-3 py-3 font-mono">{robot.distance_travelled}</td><td className="px-3 py-3 font-mono">{robot.average_task_seconds == null ? "—" : `${robot.average_task_seconds.toFixed(2)} s`}</td><td className="px-3 py-3 font-mono">{robot.waiting_seconds.toFixed(2)} s</td><td className="px-3 py-3 font-mono">{robot.blocked_attempts}</td><td className="px-3 py-3 font-mono">{(robot.utilization * 100).toFixed(1)}%</td>
            </tr>)}</tbody>
          </table>
        </div> : <Empty>Robot performance is available after a simulation run records at least one snapshot.</Empty>}
      </SectionCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title="Robot distance traveled" detail="Measured cell moves in the selected run.">
          <ProgressBars rows={robotAnalytics.map((robot) => ({ label: robot.robot_id, value: robot.distance_travelled }))} valueLabel="No robot distance recorded yet." format={(value) => `${value} cells`} />
        </SectionCard>
        <SectionCard title="Robot utilization" detail="Busy ticks divided by total ticks for each robot.">
          <ProgressBars rows={robotAnalytics.map((robot) => ({ label: robot.robot_id, value: robot.utilization * 100, color: "bg-violet-500" }))} valueLabel="No utilization measurements recorded yet." format={(value) => `${value.toFixed(1)}%`} />
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <SectionCard title="Measured waiting bottlenecks" detail="Full-run waiting time comes from per-robot counters; it is not limited by the recent event-log window.">
          {longestWaits.length ? <ProgressBars rows={longestWaits.map(([robotId, value]) => ({ label: robotId, value, color: "bg-orange-400" }))} valueLabel="No robot waiting time was recorded." format={(value) => `${value.toFixed(2)} s`} /> : <Empty>No recorded robot waiting time for this run.</Empty>}
        </SectionCard>
        <SectionCard title="Average measured delivery time" detail="Per-robot averages include only deliveries whose assignment and completion both occurred in this run.">
          <ProgressBars rows={robotAnalytics.filter((robot) => robot.average_task_seconds != null).map((robot) => ({ label: robot.robot_id, value: robot.average_task_seconds ?? 0, color: "bg-violet-500" }))} valueLabel="No complete task timing samples are available." format={(value) => `${value.toFixed(2)} s`} />
        </SectionCard>
      </div>

      <SectionCard title="Recent coordination events" detail="Recent wait, blocked, route-recalculation, and completion events. The backend retains the latest 1,000 categorized events per run.">
        {recentEvents.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs">
          <thead><tr className="border-b border-border-subtle text-[10px] uppercase tracking-wide text-text-muted"><th className="px-3 py-2">Tick</th><th className="px-3 py-2">Event</th><th className="px-3 py-2">Robot</th><th className="px-3 py-2">Task</th><th className="px-3 py-2">Detail</th></tr></thead>
          <tbody>{recentEvents.map((event, index) => <tr key={`${event.tick}-${event.kind}-${index}`} className="border-b border-border-subtle last:border-0"><td className="px-3 py-2 font-mono">{event.tick}</td><td className="px-3 py-2 capitalize">{event.kind.replaceAll("_", " ")}</td><td className="px-3 py-2">{event.robot_id ?? "—"}</td><td className="px-3 py-2">{event.task_id ?? "—"}</td><td className="px-3 py-2 text-text-secondary">{event.message}</td></tr>)}</tbody>
        </table></div> : <Empty>No relevant coordination events were recorded.</Empty>}
      </SectionCard>

      <SectionCard title="Pathfinding comparison" detail="BFS, DFS, and A* receive the same current warehouse obstacles, start cell, and goal cell. Results are recorded with a scenario ID.">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-text-secondary">{pathPair ? `Compare (${pathPair.start.row}, ${pathPair.start.col}) → (${pathPair.goal.row}, ${pathPair.goal.col})` : "Add a task with valid pickup/drop-off stations and at least one online robot."}</p>
          <button type="button" onClick={runPathComparison} disabled={!pathPair || pathBusy} className="rounded-lg bg-brand-cyan px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">{pathBusy ? "Comparing…" : "Compare BFS / DFS / A*"}</button>
        </div>
        {recentPathComparison ? <ComparisonRows record={recentPathComparison} /> : <Empty>Run a pathfinding comparison to record algorithm performance on an identical input.</Empty>}
        {!!data?.pathfinding_comparisons.length && <p className="mt-3 text-[10px] text-text-muted">{data.pathfinding_comparisons.length} recorded pathfinding comparison(s) across scenarios.</p>}
      </SectionCard>

      <TaskAllocationOptimizer grid={grid} tasks={tasks} scenarioId={scenarioId} onComparisonRecorded={refreshAnalytics} />

      {latestAllocation && <SectionCard title="Recorded GA and PSO comparison" detail={`Same allocation input fingerprint · scenario ${latestAllocation.scenario_id}`}>
        <div className="mb-3 rounded-lg bg-surface-gray px-3 py-2 text-xs text-text-secondary">{latestAllocation.comparison.explanation}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          {[latestAllocation.comparison.ga, latestAllocation.comparison.pso].map((result) => <div key={result.algorithm} className="rounded-lg border border-border-subtle p-3">
            <div className="flex justify-between gap-2 text-xs"><strong>{result.algorithm.toUpperCase()}</strong><span>{result.execution_time_ms.toFixed(2)} ms</span></div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div><dt className="text-text-muted">Fitness</dt><dd className="font-mono">{result.best_fitness.toFixed(2)}</dd></div><div><dt className="text-text-muted">Estimated distance</dt><dd className="font-mono">{result.total_estimated_distance} cells</dd></div><div><dt className="text-text-muted">Assignments</dt><dd className="font-mono">{result.successful_assignments}/{result.pending_task_count}</dd></div><div><dt className="text-text-muted">Fitness samples</dt><dd className="font-mono">{result.fitness_history.length}</dd></div>
            </dl>
          </div>)}
        </div>
        <div className="mt-4"><FitnessHistoryComparison ga={latestAllocation.comparison.ga} pso={latestAllocation.comparison.pso} /></div>
      </SectionCard>}

      <SectionCard title="Current run configuration" detail={currentRun ? `Run ${currentRun.run_id} · started ${new Date(currentRun.started_at).toLocaleString()}` : "The algorithm setup is shown; run counters are unavailable until a simulation is recorded."}>
        <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Pathfinding", currentRun?.pathfinding_algorithm.toUpperCase() ?? metrics.pathAlgorithm],
            ["Task allocation", currentRun?.allocation_algorithm ?? metrics.allocationAlgorithm],
            ["Ticks", currentRun?.tick ?? "—"],
            ["Path searches", simulationSession ? simulationSession.path_searches : "—"],
          ].map(([label, value]) => <div key={label} className="rounded-lg bg-surface-gray px-3 py-2.5"><dt className="text-text-secondary">{label}</dt><dd className="mt-1 font-mono font-semibold text-text-main">{value}</dd></div>)}
        </dl>
      </SectionCard>

      <SectionCard title="Current and historical runs" detail="Historical records are captured when a run is reset. Current runs remain available until the in-memory store is cleared or the server restarts.">
        {recentRuns.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead><tr className="border-b border-border-subtle text-[10px] uppercase tracking-wide text-text-muted"><th className="px-3 py-2">Type</th><th className="px-3 py-2">Scenario</th><th className="px-3 py-2">Run</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Ticks</th><th className="px-3 py-2">Tasks</th><th className="px-3 py-2">Distance</th><th className="px-3 py-2">Started</th></tr></thead>
            <tbody>{recentRuns.map((run) => <tr key={`${run.simulation_id}-${run.run_id}`} className="border-b border-border-subtle last:border-0"><td className="px-3 py-2">{data?.historical_runs.some((item) => item.run_id === run.run_id) ? "Historical" : "Current"}</td><td className="px-3 py-2 font-mono">{run.scenario_id}</td><td className="px-3 py-2 font-mono">{run.run_id.slice(0, 8)}</td><td className="px-3 py-2">{run.status}</td><td className="px-3 py-2 font-mono">{run.tick}</td><td className="px-3 py-2 font-mono">{run.completed_tasks}/{run.task_total}</td><td className="px-3 py-2 font-mono">{run.distance_travelled}</td><td className="px-3 py-2">{new Date(run.started_at).toLocaleString()}</td></tr>)}</tbody>
          </table>
        </div> : <Empty>No simulation runs have been recorded yet.</Empty>}
        <p className="mt-3 text-[10px] text-text-muted">The current archive is held in memory and bounded to recent runs/comparisons. It is not durable storage.</p>
      </SectionCard>
    </PageContainer>
  );
}
