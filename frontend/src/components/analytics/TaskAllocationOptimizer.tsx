import { Activity, LoaderCircle, Play, Sparkles } from "lucide-react";
import { useState } from "react";
import { ApiClientError, compareOptimizers, createOptimizationRequest, runOptimization } from "../../services/api";
import type { OptimizationAlgorithm, OptimizationComparison, OptimizationParameters, OptimizationResult, WarehouseTask } from "../../types";
import type { WarehouseGridData } from "../../simulation";

interface TaskAllocationOptimizerProps {
  grid: WarehouseGridData;
  tasks: WarehouseTask[];
  scenarioId?: string;
  onComparisonRecorded?: () => void;
}

interface OptimizerDraft {
  populationSize: number;
  generations: number;
  iterations: number;
  mutationRate: number;
  inertiaWeight: number;
  cognitiveWeight: number;
  socialWeight: number;
  seed: string;
}

const INITIAL_PARAMETERS: OptimizerDraft = {
  populationSize: 36,
  generations: 60,
  iterations: 60,
  mutationRate: 0.12,
  inertiaWeight: 0.72,
  cognitiveWeight: 1.49,
  socialWeight: 1.49,
  seed: "",
};

function asParameters(draft: OptimizerDraft): OptimizationParameters {
  const seed = draft.seed.trim() ? Number(draft.seed) : null;
  return {
    population_size: draft.populationSize,
    generations: draft.generations,
    iterations: draft.iterations,
    mutation_rate: draft.mutationRate,
    inertia_weight: draft.inertiaWeight,
    cognitive_weight: draft.cognitiveWeight,
    social_weight: draft.socialWeight,
    seed: seed !== null && Number.isFinite(seed) ? seed : null,
  };
}

function FitnessChart({ result }: { result: OptimizationResult }) {
  const values = result.fitness_history;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  const points = values.map((value, index) => {
    const x = values.length < 2 ? 250 : 8 + (index / (values.length - 1)) * 484;
    const y = 118 - ((value - min) / spread) * 104;
    return `${x},${y}`;
  }).join(" ");
  const finalPoint = points.split(" ").pop()?.split(",") ?? ["250", "118"];

  return (
    <div className="rounded-lg border border-border-subtle bg-surface-gray p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-main">Fitness convergence</span>
        <span className="font-mono text-[10px] text-text-secondary">{values.length} samples</span>
      </div>
      {values.length > 0 ? (
        <svg viewBox="0 0 500 132" className="mt-2 h-32 w-full" role="img" aria-label={`${result.algorithm.toUpperCase()} fitness history`}>
          <line x1="8" y1="120" x2="492" y2="120" stroke="currentColor" className="text-border-subtle" strokeWidth="1" />
          <polyline points={points} fill="none" stroke="var(--sw-brand-cyan, #0891b2)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={finalPoint[0]} cy={finalPoint[1]} r="4" fill="var(--sw-brand-orange, #f97316)" />
        </svg>
      ) : <p className="mt-2 text-xs text-text-muted">No fitness samples returned.</p>}
      <div className="flex justify-between text-[10px] text-text-muted"><span>Initial</span><span>Final: {result.best_fitness.toFixed(2)}</span></div>
    </div>
  );
}

function ResultPanel({ result }: { result: OptimizationResult }) {
  const label = result.algorithm === "ga" ? "Genetic Algorithm (GA)" : "Particle Swarm Optimization (PSO)";
  const maxLoad = Math.max(1, ...result.workload_distribution.map((robot) => robot.estimated_distance));

  return (
    <article className="min-w-0 rounded-xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-xs)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-text-main">{label}</h3>
          <p className="mt-1 text-xs text-text-secondary">{result.successful_assignments} / {result.pending_task_count} pending tasks recommended</p>
        </div>
        <span className="rounded-full bg-surface-gray px-2.5 py-1 font-mono text-[10px] text-text-secondary">{result.execution_time_ms.toFixed(2)} ms</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Fitness", result.best_fitness.toFixed(2)],
          ["Route distance", `${result.total_estimated_distance} cells`],
          ["Workload σ", result.workload_balance_std_dev.toFixed(2)],
          ["A* prep", `${result.path_preprocessing_time_ms.toFixed(2)} ms`],
        ].map(([name, value]) => (
          <div key={name} className="rounded-lg bg-surface-gray px-2.5 py-2">
            <dt className="text-[10px] uppercase tracking-wide text-text-muted">{name}</dt>
            <dd className="mt-1 font-mono text-xs font-semibold text-text-main">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <FitnessChart result={result} />
        <div className="rounded-lg border border-border-subtle p-3">
          <h4 className="text-xs font-semibold text-text-main">Robot workload</h4>
          <div className="mt-2 max-h-36 space-y-2 overflow-y-auto">
            {result.workload_distribution.length ? result.workload_distribution.map((robot) => (
              <div key={robot.robot_id} className="grid grid-cols-[minmax(64px,1fr)_2fr_auto] items-center gap-2 text-[10px]">
                <span className="truncate font-medium text-text-secondary">{robot.robot_id} <span className="text-text-muted">({robot.status.toLowerCase()})</span></span>
                <div className="h-2 overflow-hidden rounded-full bg-surface-gray"><div className="h-full rounded-full bg-brand-cyan" style={{ width: `${robot.estimated_distance ? Math.max(4, robot.estimated_distance / maxLoad * 100) : 0}%` }} /></div>
                <span className="font-mono text-text-main">{robot.task_count} task · {robot.estimated_distance}</span>
              </div>
            )) : <p className="text-xs text-text-muted">No robots in this warehouse.</p>}
          </div>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead><tr className="border-b border-border-subtle text-[10px] uppercase tracking-wide text-text-muted"><th className="px-2 py-2">Robot</th><th className="px-2 py-2">Pending task</th><th className="px-2 py-2">Priority</th><th className="px-2 py-2">A* route</th><th className="px-2 py-2">Status</th></tr></thead>
          <tbody>
            {result.assignments.map((assignment) => (
              <tr key={`${assignment.robot_id}-${assignment.task_id}`} className="border-b border-border-subtle last:border-0">
                <td className="px-2 py-2 font-semibold text-text-main">{assignment.robot_id}</td>
                <td className="px-2 py-2 text-text-secondary">{assignment.task_id}</td>
                <td className="px-2 py-2 text-text-secondary">{assignment.priority}</td>
                <td className="px-2 py-2 font-mono text-text-secondary">{assignment.estimated_distance} cells</td>
                <td className="px-2 py-2 text-text-secondary">{assignment.status}</td>
              </tr>
            ))}
            {!result.assignments.length && <tr><td colSpan={5} className="px-2 py-4 text-center text-text-muted">No pending tasks could be assigned to an available robot.</td></tr>}
          </tbody>
        </table>
      </div>
      {(result.unassigned_task_ids.length > 0 || result.unreachable_task_ids.length > 0) && (
        <p className="mt-3 text-[11px] leading-relaxed text-text-secondary">
          Unassigned: {result.unassigned_task_ids.join(", ") || "none"}. Unreachable from every available robot: {result.unreachable_task_ids.join(", ") || "none"}.
        </p>
      )}
    </article>
  );
}

export function TaskAllocationOptimizer({ grid, tasks, scenarioId, onComparisonRecorded }: TaskAllocationOptimizerProps) {
  const [algorithm, setAlgorithm] = useState<OptimizationAlgorithm>("ga");
  const [draft, setDraft] = useState(INITIAL_PARAMETERS);
  const [result, setResult] = useState<OptimizationResult | null>(null);
  const [comparison, setComparison] = useState<OptimizationComparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setNumber = (key: Exclude<keyof OptimizerDraft, "seed">, value: string) => {
    setDraft((current) => ({ ...current, [key]: value === "" ? 0 : Number(value) }));
  };

  const executeSingle = async () => {
    setBusy(true);
    setError(null);
    setComparison(null);
    try {
      const request = createOptimizationRequest(grid, tasks, asParameters(draft));
      setResult(await runOptimization(algorithm, request));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : cause instanceof Error ? cause.message : "Optimization failed.");
    } finally {
      setBusy(false);
    }
  };

  const executeComparison = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const request = createOptimizationRequest(grid, tasks, asParameters(draft));
      const savedComparison = await compareOptimizers({ ...request, scenario_id: scenarioId ?? request.scenario_id });
      setComparison(savedComparison);
      onComparisonRecorded?.();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : cause instanceof Error ? cause.message : "Comparison failed.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass = "mt-1 w-full rounded-lg border border-border-subtle bg-surface-white px-2.5 py-2 text-xs text-text-main outline-none focus:border-brand-cyan";
  const numberField = (label: string, key: Exclude<keyof OptimizerDraft, "seed">, min: number, max: number, step = 1) => (
    <label key={key} className="text-[11px] font-medium text-text-secondary">
      {label}
      <input className={inputClass} type="number" min={min} max={max} step={step} value={draft[key]} onChange={(event) => setNumber(key, event.target.value)} />
    </label>
  );

  return (
    <section className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand-cyan" aria-hidden="true" /><h2 className="text-sm font-semibold text-text-main">AI task allocation optimizer</h2></div>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-text-secondary">Compare GA and discrete PSO recommendations using the same warehouse, robot, task, and A* route-cost inputs. This analysis does not assign tasks or move robots. Scenario: <span className="font-mono">{scenarioId ?? "current input"}</span></p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary"><Activity className="h-3.5 w-3.5" />{tasks.filter((task) => task.status === "Pending").length} pending · {grid.robots.filter((robot) => robot.status === "AVAILABLE" && !robot.currentTaskId).length} available</span>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[220px_1fr]">
        <div className="space-y-3">
          <label className="block text-[11px] font-medium text-text-secondary">Algorithm
            <select className={inputClass} value={algorithm} onChange={(event) => setAlgorithm(event.target.value as OptimizationAlgorithm)}>
              <option value="ga">Genetic Algorithm (GA)</option><option value="pso">Particle Swarm Optimization (PSO)</option>
            </select>
          </label>
          <label className="block text-[11px] font-medium text-text-secondary">Random seed (optional)
            <input className={inputClass} type="number" min={0} max={4294967295} value={draft.seed} placeholder="Random" onChange={(event) => setDraft((current) => ({ ...current, seed: event.target.value }))} />
          </label>
          <div className="flex flex-col gap-2">
            <button type="button" onClick={executeSingle} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-cyan px-3 py-2.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60">
              {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Run selected algorithm
            </button>
            <button type="button" onClick={executeComparison} disabled={busy} className="rounded-lg border border-border-subtle px-3 py-2.5 text-xs font-semibold text-text-main transition hover:bg-surface-gray disabled:cursor-wait disabled:opacity-60">Compare GA and PSO</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-4">
          {numberField("Population (4–120)", "populationSize", 4, 120)}
          {numberField("GA generations", "generations", 1, 300)}
          {numberField("PSO iterations", "iterations", 1, 300)}
          {numberField("Mutation rate (0–1)", "mutationRate", 0, 1, 0.01)}
          {numberField("Inertia (0–1.5)", "inertiaWeight", 0, 1.5, 0.01)}
          {numberField("Cognitive weight", "cognitiveWeight", 0, 3, 0.01)}
          {numberField("Social weight", "socialWeight", 0, 3, 0.01)}
        </div>
      </div>

      {error && <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
      {comparison && (
        <div className="mt-5 space-y-3">
          <div className="rounded-lg border border-brand-cyan/30 bg-surface-gray p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-text-main">{comparison.winner === "tie" ? "Tie" : `${comparison.winner.toUpperCase()} recommended`}</span>
              <span className="text-[11px] text-text-secondary">{comparison.explanation}</span>
            </div>
          </div>
          <div className="grid gap-4 2xl:grid-cols-2"><ResultPanel result={comparison.ga} /><ResultPanel result={comparison.pso} /></div>
        </div>
      )}
      {result && <div className="mt-5"><ResultPanel result={result} /></div>}
    </section>
  );
}
