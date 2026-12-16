import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  NotificationBanner,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  StatusBadge,
} from "../components/ui";
import { ApiClientError, createPathfindingRequest, findPath } from "../services/api";
import type {
  PathfindingAlgorithm,
  PathfindingCoordinate,
  PathfindingResponse,
} from "../types";
import type {
  SearchVisualizationOverlay,
  WarehouseCoord,
  WarehouseGridData,
} from "./warehouseTypes";

interface PathfindingPanelProps {
  grid: WarehouseGridData;
  goal: WarehouseCoord | null;
  onGoalChange: (goal: WarehouseCoord | null) => void;
  onChooseGoalOnMap: () => void;
  onClearGoal: () => void;
  selectingGoal: boolean;
  onOverlayChange: (overlay: SearchVisualizationOverlay | null) => void;
}

interface SearchRun {
  response: PathfindingResponse;
  start: PathfindingCoordinate;
  goal: PathfindingCoordinate;
  robotId: string;
}

const ALGORITHMS: Array<{ value: PathfindingAlgorithm; label: string }> = [
  { value: "astar", label: "A* Search" },
  { value: "bfs", label: "Breadth-First Search" },
  { value: "dfs", label: "Depth-First Search" },
];

const ALGORITHM_LABEL: Record<PathfindingAlgorithm, string> = {
  astar: "A*",
  bfs: "BFS",
  dfs: "DFS",
};

function sameCell(left: WarehouseCoord, right: WarehouseCoord): boolean {
  return left.row === right.row && left.col === right.col;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  return error instanceof Error ? error.message : "Pathfinding request failed.";
}

export function PathfindingPanel({
  grid,
  goal,
  onGoalChange,
  onChooseGoalOnMap,
  onClearGoal,
  selectingGoal,
  onOverlayChange,
}: PathfindingPanelProps) {
  const [robotId, setRobotId] = useState(grid.robots[0]?.id ?? "");
  const [algorithm, setAlgorithm] = useState<PathfindingAlgorithm>("astar");
  const [speedMs, setSpeedMs] = useState(110);
  const [run, setRun] = useState<SearchRun | null>(null);
  const [comparison, setComparison] = useState<PathfindingResponse[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchRequestId = useRef(0);
  const comparisonRequestId = useRef(0);
  const searchAbortController = useRef<AbortController | null>(null);
  const comparisonAbortController = useRef<AbortController | null>(null);

  const cancelOutstandingRequests = () => {
    searchRequestId.current += 1;
    comparisonRequestId.current += 1;
    searchAbortController.current?.abort();
    comparisonAbortController.current?.abort();
    searchAbortController.current = null;
    comparisonAbortController.current = null;
    setIsSearching(false);
    setIsComparing(false);
  };

  const selectedRobotId = grid.robots.some((robot) => robot.id === robotId)
    ? robotId
    : grid.robots[0]?.id ?? "";
  const selectedRobot = grid.robots.find((robot) => robot.id === selectedRobotId) ?? null;
  const destinations = useMemo(
    () => [...grid.pickupPoints, ...grid.dropoffPoints],
    [grid.pickupPoints, grid.dropoffPoints],
  );
  const goalValue = useMemo(() => {
    if (!goal) return "";
    const station = destinations.find((point) => sameCell(point, goal));
    return station ? `station:${station.id}` : `cell:${goal.row}:${goal.col}`;
  }, [goal, destinations]);

  const currentStart = useMemo(
    () => selectedRobot ? { row: selectedRobot.row, col: selectedRobot.col } : null,
    [selectedRobot],
  );

  const visibleEvents = run?.response.events.slice(0, cursor) ?? [];
  const visited = new Map<string, WarehouseCoord>();
  const expanded = new Map<string, WarehouseCoord>();
  visibleEvents.forEach((event) => {
    const key = `${event.cell.row}:${event.cell.col}`;
    if (event.kind === "visited") visited.set(key, event.cell);
    if (event.kind === "expanded") expanded.set(key, event.cell);
  });

  const overlay = useMemo<SearchVisualizationOverlay | null>(() => {
    if (!goal || !currentStart) return null;
    const matchingRun = run && run.robotId === selectedRobotId &&
      sameCell(run.goal, goal) && sameCell(run.start, currentStart)
      ? run
      : null;
    const events = matchingRun?.response.events.slice(0, cursor) ?? [];
    const visitedCells = new Map<string, WarehouseCoord>();
    const expandedCells = new Map<string, WarehouseCoord>();
    events.forEach((event) => {
      const key = `${event.cell.row}:${event.cell.col}`;
      if (event.kind === "visited") visitedCells.set(key, event.cell);
      else expandedCells.set(key, event.cell);
    });
    return {
      start: currentStart,
      goal,
      visited: [...visitedCells.values()],
      expanded: [...expandedCells.values()],
      path: matchingRun?.response.path ?? [],
      showPath: Boolean(matchingRun?.response.success && cursor >= matchingRun.response.events.length),
    };
  }, [goal, currentStart, run, selectedRobotId, cursor]);

  useEffect(() => {
    onOverlayChange(overlay);
  }, [overlay, onOverlayChange]);

  const eventCount = run?.response.events.length ?? 0;
  const isPlaying = playing && cursor < eventCount;
  useEffect(() => {
    if (!isPlaying || !run) return;
    const timer = window.setTimeout(() => {
      setCursor((position) => Math.min(position + 1, eventCount));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, run, cursor, eventCount, speedMs]);

  const resetVisualization = () => {
    cancelOutstandingRequests();
    setPlaying(false);
    setCursor(0);
    setRun(null);
    setComparison(null);
    setError(null);
  };

  const handleClearGoal = () => {
    if (!goal) return;
    resetVisualization();
    onGoalChange(null);
    onClearGoal();
  };

  const handleChooseGoalOnMap = () => {
    resetVisualization();
    onChooseGoalOnMap();
  };

  const handleGoalSelect = (value: string) => {
    if (!value) {
      onGoalChange(null);
      resetVisualization();
      return;
    }
    const [kind, first, second] = value.split(":");
    if (kind === "cell") {
      onGoalChange({ row: Number(first), col: Number(second) });
    } else {
      const station = destinations.find((point) => point.id === first);
      onGoalChange(station ? { row: station.row, col: station.col } : null);
    }
    resetVisualization();
  };

  const handleSearch = async () => {
    if (!selectedRobot || !currentStart || !goal) return;
    comparisonRequestId.current += 1;
    comparisonAbortController.current?.abort();
    comparisonAbortController.current = null;
    setIsComparing(false);
    const requestId = ++searchRequestId.current;
    searchAbortController.current?.abort();
    const controller = new AbortController();
    searchAbortController.current = controller;
    setIsSearching(true);
    setError(null);
    setComparison(null);
    setRun(null);
    setCursor(0);
    setPlaying(false);
    try {
      const request = createPathfindingRequest(grid, currentStart, goal, algorithm);
      const response = await findPath(request, controller.signal);
      if (searchRequestId.current !== requestId) return;
      setRun({ response, start: currentStart, goal, robotId: selectedRobot.id });
      setPlaying(true);
    } catch (searchError) {
      if (searchRequestId.current === requestId && !controller.signal.aborted) {
        setError(getErrorMessage(searchError));
      }
    } finally {
      if (searchRequestId.current === requestId) {
        setIsSearching(false);
        searchAbortController.current = null;
      }
    }
  };

  const handleComparison = async () => {
    if (!currentStart || !goal) return;
    searchRequestId.current += 1;
    searchAbortController.current?.abort();
    searchAbortController.current = null;
    setIsSearching(false);
    const requestId = ++comparisonRequestId.current;
    comparisonAbortController.current?.abort();
    const controller = new AbortController();
    comparisonAbortController.current = controller;
    setIsComparing(true);
    setError(null);
    try {
      const results = await Promise.all(
        ALGORITHMS.map(({ value }) =>
          findPath(createPathfindingRequest(grid, currentStart, goal, value), controller.signal),
        ),
      );
      if (comparisonRequestId.current !== requestId) return;
      setComparison(results);
    } catch (comparisonError) {
      if (comparisonRequestId.current === requestId && !controller.signal.aborted) {
        setError(getErrorMessage(comparisonError));
      }
    } finally {
      if (comparisonRequestId.current === requestId) {
        setIsComparing(false);
        comparisonAbortController.current = null;
      }
    }
  };

  useEffect(() => () => {
    searchRequestId.current += 1;
    comparisonRequestId.current += 1;
    searchAbortController.current?.abort();
    comparisonAbortController.current?.abort();
  }, []);

  const currentGoalLabel = goal
    ? destinations.find((point) => sameCell(point, goal))?.id ?? `Cell (${goal.row}, ${goal.col})`
    : "No target selected";

  return (
    <section className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-widest text-[#167C8B]">Phase 04 · Backend Search</div>
          <h2 className="mt-1 text-lg font-bold text-text-main">Pathfinding & Search Visualization</h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-text-secondary">
            Select a robot and reachable destination. The FastAPI backend searches the current warehouse grid and returns the actual visited and expanded cells for playback.
          </p>
        </div>
        <StatusBadge label="BFS · DFS · A*" tone="cyan" showDot={false} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SelectInput
          id="pathfinding-robot"
          label="Robot start"
          value={selectedRobotId}
          onChange={(event) => {
            setRobotId(event.target.value);
            resetVisualization();
          }}
          options={grid.robots.map((robot) => ({
            value: robot.id,
            label: `${robot.id} · (${robot.row}, ${robot.col})`,
          }))}
        />
        <SelectInput
          id="pathfinding-goal"
          label="Destination"
          value={goalValue}
          onChange={(event) => handleGoalSelect(event.target.value)}
          options={[
            { value: "", label: "Choose a station or map cell" },
            ...destinations.map((point) => ({
              value: `station:${point.id}`,
              label: `${point.id} · ${point.type} (${point.row}, ${point.col})`,
            })),
            ...(goal && !destinations.some((point) => sameCell(point, goal))
              ? [{ value: `cell:${goal.row}:${goal.col}`, label: `Map cell (${goal.row}, ${goal.col})` }]
              : []),
          ]}
        />
        <SelectInput
          id="pathfinding-algorithm"
          label="Search algorithm"
          value={algorithm}
          onChange={(event) => {
            setAlgorithm(event.target.value as PathfindingAlgorithm);
            setRun(null);
            setComparison(null);
            setCursor(0);
            setPlaying(false);
          }}
          options={ALGORITHMS}
        />
        <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-2">
          <SecondaryButton onClick={handleChooseGoalOnMap} className="h-10 flex-1 justify-center">
            Choose goal on map
          </SecondaryButton>
          <SecondaryButton
            onClick={handleClearGoal}
            disabled={!goal}
            title="Clear selected goal"
            aria-label="Clear selected goal"
            className="h-10 flex-1 justify-center"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Goal
          </SecondaryButton>
          <PrimaryButton onClick={handleSearch} disabled={!selectedRobot || !goal || isSearching} className="h-10 flex-1 justify-center">
            {isSearching ? "Searching…" : "Start Search"}
          </PrimaryButton>
        </div>
      </div>

      {selectingGoal && (
        <NotificationBanner tone="info" title="Choose a target cell" description="Click a walkable or blocked cell on the warehouse canvas. The backend will validate the target and report a helpful error if it is blocked." />
      )}
      {error && <NotificationBanner tone="error" title="Pathfinding Error" description={error} />}
      {run && !run.response.success && (
        <NotificationBanner tone="warning" title="No path found" description={run.response.message ?? "The destination is unreachable from this robot."} />
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface-gray p-3">
        {!isPlaying ? (
          <PrimaryButton onClick={() => setPlaying(true)} disabled={!run || cursor >= eventCount} className="px-3 py-1.5">
            {cursor > 0 ? "Resume" : "Start"}
          </PrimaryButton>
        ) : (
          <SecondaryButton onClick={() => setPlaying(false)} className="px-3 py-1.5">Pause</SecondaryButton>
        )}
        <SecondaryButton onClick={() => setCursor((position) => Math.min(position + 1, eventCount))} disabled={!run || cursor >= eventCount} className="px-3 py-1.5">Next Step</SecondaryButton>
        <SecondaryButton onClick={resetVisualization} className="px-3 py-1.5">Reset</SecondaryButton>
        <div className="w-36">
          <SelectInput
            id="pathfinding-speed"
            label="Animation speed"
            value={String(speedMs)}
            onChange={(event) => setSpeedMs(Number(event.target.value))}
            options={[
              { value: "45", label: "Fast" },
              { value: "110", label: "Normal" },
              { value: "260", label: "Slow" },
            ]}
          />
        </div>
        <div className="ml-auto min-w-52 text-right text-xs text-text-secondary">
          <div className="font-mono font-semibold text-text-main">{cursor} / {eventCount} search events</div>
          <div>{visited.size} visited · {expanded.size} expanded · target {currentGoalLabel}</div>
        </div>
      </div>

      {run && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Path found", run.response.success ? "Yes" : "No"],
            ["Path length", `${run.response.path_length} cells`],
            ["Visited / Expanded", `${run.response.visited_count} / ${run.response.expanded_count}`],
            ["Execution time", `${run.response.execution_time_ms.toFixed(3)} ms`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border-subtle px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">{label}</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-text-main">{value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-subtle pt-3 text-[11px] text-text-secondary">
        {[
          ["#22A06B", "Start"],
          ["#FF851B", "Goal"],
          ["#B3ECF4", "Visited"],
          ["#FFD4AA", "Expanded"],
          ["#38C6D8", "Final path"],
          ["#94A3B8", "Blocked"],
        ].map(([color, label]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-black/10" style={{ backgroundColor: color }} />{label}
          </span>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 text-xs lg:grid-cols-3">
        <p className="rounded-lg border border-soft-cyan-border bg-soft-cyan/50 p-3"><strong>BFS:</strong> explores level by level and guarantees a shortest path on this unweighted grid.</p>
        <p className="rounded-lg border border-border-subtle bg-surface-gray p-3"><strong>DFS:</strong> follows a branch deeply; its first route may not be the shortest.</p>
        <p className="rounded-lg border border-soft-orange-border bg-soft-orange/50 p-3"><strong>A*:</strong> uses Manhattan distance to guide the search and is optimal here; it is not always faster than BFS.</p>
      </div>

      <div className="mt-4 border-t border-border-subtle pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-text-main">Algorithm comparison</h3>
            <p className="mt-0.5 text-[11px] text-text-secondary">Runs all three backend searches against the same grid, robot, and goal.</p>
          </div>
          <SecondaryButton onClick={handleComparison} disabled={!currentStart || !goal || isComparing} className="px-3 py-1.5">
            {isComparing ? "Comparing…" : "Compare BFS, DFS, A*"}
          </SecondaryButton>
        </div>
        {comparison && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-[10px] uppercase tracking-wider text-text-secondary">
                  <th className="px-3 py-2 font-semibold">Algorithm</th>
                  <th className="px-3 py-2 font-semibold">Path found</th>
                  <th className="px-3 py-2 font-semibold">Path length</th>
                  <th className="px-3 py-2 font-semibold">Visited</th>
                  <th className="px-3 py-2 font-semibold">Expanded</th>
                  <th className="px-3 py-2 font-semibold">Time</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((result) => (
                  <tr key={result.algorithm} className="border-b border-border-subtle last:border-0">
                    <td className="px-3 py-2.5 font-semibold text-text-main">{ALGORITHM_LABEL[result.algorithm]}</td>
                    <td className="px-3 py-2.5"><StatusBadge label={result.success ? "Yes" : "No"} tone={result.success ? "success" : "error"} /></td>
                    <td className="px-3 py-2.5 font-mono">{result.success ? result.path_length : "—"}</td>
                    <td className="px-3 py-2.5 font-mono">{result.visited_count}</td>
                    <td className="px-3 py-2.5 font-mono">{result.expanded_count}</td>
                    <td className="px-3 py-2.5 font-mono">{result.execution_time_ms.toFixed(3)} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
