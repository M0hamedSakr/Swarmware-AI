import { Pause, Play, Plus, RotateCcw, StepForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  NotificationBanner,
  PageContainer,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  SectionHeader,
  StatusBadge,
} from "../components/ui";
import type { WarehouseTask } from "../types";
import type { SimulationSnapshot } from "../types";
import { ApiClientError, controlSimulation, createSimulationStartRequest, startSimulation } from "../services/api";
import {
  PathfindingPanel,
  WarehouseCanvas,
  WarehouseControls,
  WarehouseInfoPanel,
  WarehouseToolbar,
  applyToolToCell,
  computeWarehouseStats,
  createDefaultWarehouse,
  createEmptyWarehouse,
  getSelectedCellDetails,
  getRobotPaths,
  resizeWarehouseGrid,
  type AllocationAlgorithm,
  type PathAlgorithm,
  type SimulationMetrics,
  type WarehouseCoord,
  type WarehouseEditorTool,
  type WarehouseGridData,
  type SearchVisualizationOverlay,
  type WarehouseCellType,
  type WarehouseRobotStatus,
} from "../simulation";

interface WarehouseSimulationPageProps {
  grid: WarehouseGridData;
  onChangeGrid: (nextGrid: WarehouseGridData) => void;
  tasks: WarehouseTask[];
  onChangeTasks: (nextTasks: WarehouseTask[]) => void;
  metrics: SimulationMetrics;
  onChangeMetrics: (nextMetrics: SimulationMetrics) => void;
  simulationSession: SimulationSnapshot | null;
  onChangeSimulationSession: (session: SimulationSnapshot | null) => void;
  onOpenAddTask: () => void;
}

interface FeedbackState {
  tone: "error" | "success" | "info";
  title: string;
  description: string;
}

export function WarehouseSimulationPage({
  grid,
  onChangeGrid,
  tasks,
  onChangeTasks,
  metrics,
  onChangeMetrics,
  simulationSession,
  onChangeSimulationSession,
  onOpenAddTask,
}: WarehouseSimulationPageProps) {
  const [activeTool, setActiveTool] = useState<WarehouseEditorTool>("SELECT");
  const [showGrid, setShowGrid] = useState(true);
  const [selectedCell, setSelectedCell] = useState<WarehouseCoord | null>(null);
  const [pathGoal, setPathGoal] = useState<WarehouseCoord | null>(null);
  const [selectingPathGoal, setSelectingPathGoal] = useState(false);
  const [searchOverlay, setSearchOverlay] = useState<SearchVisualizationOverlay | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [speedMs, setSpeedMs] = useState(520);
  const speedCustomized = useRef(false);
  const [controlBusy, setControlBusy] = useState(false);
  const [pathAlgorithm, setPathAlgorithm] = useState<PathAlgorithm>("ASTAR");
  const [allocationAlgorithm, setAllocationAlgorithm] = useState<AllocationAlgorithm>("GA");
  const [activity, setActivity] = useState<string[]>(["Ready · create tasks and start the fleet."]);
  const running = simulationSession?.status === "RUNNING";
  const commandInFlight = useRef(false);

  const stats = useMemo(() => computeWarehouseStats(grid), [grid]);

  const selectedDetails = useMemo(() => {
    if (!selectedCell) return null;
    return getSelectedCellDetails(grid, selectedCell.row, selectedCell.col);
  }, [grid, selectedCell]);

  const paths = useMemo(
    () => getRobotPaths(grid, tasks, pathAlgorithm),
    [grid, tasks, pathAlgorithm],
  );

  const applySnapshot = (snapshot: SimulationSnapshot) => {
    const robotStateById = new Map(snapshot.robots.map((robot) => [robot.robot_id, robot]));
    const cells = snapshot.warehouse.cells.map((row) => [...row]) as WarehouseCellType[][];
    for (const robot of snapshot.warehouse.robots) {
      if (cells[robot.row]?.[robot.col] === "EMPTY") cells[robot.row][robot.col] = "ROBOT";
    }
    onChangeGrid({
      rows: snapshot.warehouse.rows,
      cols: snapshot.warehouse.cols,
      cells,
      pickupPoints: snapshot.warehouse.pickup_points,
      dropoffPoints: snapshot.warehouse.dropoff_points,
      reservedCells: snapshot.reserved_cells,
      robots: snapshot.warehouse.robots.map((robot) => {
        const execution = robotStateById.get(robot.id);
        return {
          id: robot.id,
          row: robot.row,
          col: robot.col,
          battery: robot.battery,
          status: robot.status as WarehouseRobotStatus,
          currentTaskId: robot.current_task_id,
          motionState: execution?.state,
          carryingTaskId: execution?.carrying_task_id,
          plannedPath: execution?.planned_path,
          waitingTicks: execution?.waiting_ticks,
          deliveredCount: execution?.delivered_count,
          distanceTravelled: execution?.distance_travelled,
        };
      }),
    });
    onChangeTasks(snapshot.tasks.map((task) => ({
      id: task.id,
      pickupLocation: task.pickup_location,
      dropOffLocation: task.dropoff_location,
      priority: task.priority,
      status: task.status,
      assignedRobotId: task.assigned_robot_id,
      createdAt: task.created_at,
    })));
    onChangeMetrics({
      ticks: snapshot.tick,
      distance: snapshot.distance_travelled,
      collisionsAvoided: snapshot.collision_holds,
      pathSearches: snapshot.path_searches,
      completedTasks: snapshot.completed_task_count,
      pathAlgorithm: snapshot.pathfinding_algorithm.toUpperCase() as PathAlgorithm,
      allocationAlgorithm: snapshot.allocation_algorithm,
    });
    setPathAlgorithm(snapshot.pathfinding_algorithm.toUpperCase() as PathAlgorithm);
    setAllocationAlgorithm(snapshot.allocation_algorithm);
    setActivity([...snapshot.event_log].reverse().slice(0, 12));
    if (!speedCustomized.current) setSpeedMs(snapshot.speed_ms);
    onChangeSimulationSession(snapshot);
  };

  const showControlError = (cause: unknown) => {
    setFeedback({
      tone: "error",
      title: "Simulation Request Failed",
      description: cause instanceof ApiClientError
        ? cause.message
        : cause instanceof Error ? cause.message : "Unable to update the simulation.",
    });
    if (simulationSession && cause instanceof ApiClientError) {
      if (cause.statusCode === 404) onChangeSimulationSession(null);
      else onChangeSimulationSession({ ...simulationSession, status: "PAUSED" });
    }
  };

  const withControlLock = async (action: () => Promise<void>) => {
    if (commandInFlight.current) return;
    commandInFlight.current = true;
    setControlBusy(true);
    try {
      await action();
    } catch (cause) {
      showControlError(cause);
    } finally {
      commandInFlight.current = false;
      setControlBusy(false);
    }
  };

  const toggleSimulation = () => withControlLock(async () => {
    if (!simulationSession) {
      const request = createSimulationStartRequest(grid, tasks, pathAlgorithm, allocationAlgorithm, speedMs);
      applySnapshot(await startSimulation(request));
    } else if (simulationSession.status === "RUNNING") {
      applySnapshot(await controlSimulation("pause", simulationSession.simulation_id));
    } else if (simulationSession.status !== "COMPLETED") {
      applySnapshot(await controlSimulation("resume", simulationSession.simulation_id));
    }
  });

  const singleStep = () => withControlLock(async () => {
    let session = simulationSession;
    if (!session) {
      const request = createSimulationStartRequest(grid, tasks, pathAlgorithm, allocationAlgorithm, speedMs);
      session = await startSimulation(request);
      applySnapshot(session);
    }
    if (session.status !== "COMPLETED") {
      applySnapshot(await controlSimulation("step", session.simulation_id));
    }
  });

  const resetRun = () => withControlLock(async () => {
    let session = simulationSession;
    if (!session) {
      const request = createSimulationStartRequest(grid, tasks, pathAlgorithm, allocationAlgorithm, speedMs);
      session = await startSimulation(request);
    }
    applySnapshot(await controlSimulation("reset", session.simulation_id));
  });

  const stepRef = useRef(singleStep);
  useEffect(() => {
    stepRef.current = singleStep;
  });

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => void stepRef.current(), speedMs);
    return () => window.clearInterval(timer);
  }, [running, speedMs, simulationSession?.simulation_id]);

  const handleCellAction = (row: number, col: number) => {
    if (running) {
      setFeedback({ tone: "info", title: "Pause Before Editing", description: "Pause or reset the active run before changing the warehouse." });
      return;
    }
    const result = applyToolToCell(grid, activeTool, row, col);

    if (!result.validation.ok) {
      setFeedback({
        tone: "error",
        title: "Invalid Placement",
        description: result.validation.error ?? "Cannot modify this cell.",
      });
      return;
    }

    onChangeSimulationSession(null);
    onChangeGrid(result.grid);
    if (result.notice) {
      setFeedback({
        tone: "info",
        title: "Grid Updated",
        description: result.notice,
      });
    }
  };

  const handleCanvasSelection = (coord: WarehouseCoord | null) => {
    setSelectedCell(coord);
    if (selectingPathGoal && coord) {
      setPathGoal(coord);
      setSelectingPathGoal(false);
      setFeedback({
        tone: "info",
        title: "Pathfinding Goal Selected",
        description: `Target cell set to (${coord.row}, ${coord.col}).`,
      });
    }
  };

  const handleChoosePathGoal = () => {
    setActiveTool("SELECT");
    setSelectingPathGoal(true);
    setFeedback(null);
  };

  const handleClearPathGoal = () => {
    setSelectingPathGoal(false);
    setSearchOverlay(null);
    setSelectedCell((current) =>
      current && pathGoal && current.row === pathGoal.row && current.col === pathGoal.col
        ? null
        : current,
    );
    if (feedback?.title === "Pathfinding Goal Selected") setFeedback(null);
  };

  const releaseActiveTasks = () => {
    onChangeSimulationSession(null);
    onChangeTasks(tasks.map((task) =>
      task.status === "Assigned" || task.status === "In Progress"
        ? { ...task, status: "Pending", assignedRobotId: null }
        : task,
    ));
  };

  const handleResizeGrid = (rows: number, cols: number) => {
    if (running) {
      setFeedback({ tone: "info", title: "Pause Before Editing", description: "Pause or reset the active run before resizing the warehouse." });
      return;
    }
    const resized = resizeWarehouseGrid(grid, rows, cols);
    onChangeSimulationSession(null);
    onChangeGrid(resized);
    if (
      selectedCell &&
      (selectedCell.row >= rows || selectedCell.col >= cols)
    ) {
      setSelectedCell(null);
    }
    setFeedback({
      tone: "success",
      title: "Grid Resized",
      description: `Warehouse dimensions updated to ${resized.rows} × ${resized.cols}.`,
    });
  };

  const handleGenerateDefault = () => {
    if (running) {
      setFeedback({ tone: "info", title: "Pause Before Editing", description: "Pause or reset the active run before changing the warehouse." });
      return;
    }
    const generated = createDefaultWarehouse(grid.rows, grid.cols);
    onChangeGrid(generated);
    releaseActiveTasks();
    setSelectedCell(null);
    setFeedback({
      tone: "success",
      title: "Default Warehouse Generated",
      description: `Generated connected layout (${generated.rows} × ${generated.cols}) with shelves, obstacles, pickup/drop-off points, and ${generated.robots.length} robots.`,
    });
  };

  const handleResetWarehouse = () => {
    if (running) {
      setFeedback({ tone: "info", title: "Pause Before Editing", description: "Pause or reset the active run before changing the warehouse." });
      return;
    }
    const reset = createDefaultWarehouse();
    onChangeGrid(reset);
    releaseActiveTasks();
    setSelectedCell(null);
    setFeedback({
      tone: "success",
      title: "Warehouse Reset",
      description: `Restored default ${reset.rows} × ${reset.cols} warehouse environment.`,
    });
  };

  const handleClearWarehouse = () => {
    if (running) {
      setFeedback({ tone: "info", title: "Pause Before Editing", description: "Pause or reset the active run before changing the warehouse." });
      return;
    }
    const cleared = createEmptyWarehouse(grid.rows, grid.cols);
    onChangeGrid(cleared);
    releaseActiveTasks();
    setSelectedCell(null);
    setFeedback({
      tone: "info",
      title: "Warehouse Cleared",
      description: `Cleared all elements from the ${cleared.rows} × ${cleared.cols} warehouse grid.`,
    });
  };

  return (
    <PageContainer>
      <section className="rounded-xl border border-border-subtle bg-surface-white p-5 shadow-[var(--sw-shadow-sm)]">
        <SectionHeader
          eyebrow="Interactive 2D Environment"
          title="Warehouse Simulation"
          subtitle="Edit the grid, choose search and allocation algorithms, then dispatch robots through pickup and drop-off tasks."
          badge={<StatusBadge label="Simulation Ready" tone="cyan" />}
        />
      </section>

      <WarehouseControls
        rows={grid.rows}
        cols={grid.cols}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((prev) => !prev)}
        onResizeGrid={handleResizeGrid}
        onGenerateDefault={handleGenerateDefault}
        onResetWarehouse={handleResetWarehouse}
        onClearWarehouse={handleClearWarehouse}
      />

      <WarehouseToolbar
        activeTool={activeTool}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (feedback?.tone === "error") {
            setFeedback(null);
          }
        }}
      />

      <PathfindingPanel
        grid={grid}
        goal={pathGoal}
        onGoalChange={(nextGoal) => {
          setPathGoal(nextGoal);
          setSelectingPathGoal(false);
        }}
        onChooseGoalOnMap={handleChoosePathGoal}
        onClearGoal={handleClearPathGoal}
        selectingGoal={selectingPathGoal}
        onOverlayChange={setSearchOverlay}
      />

      <section className="grid grid-cols-1 gap-4 rounded-xl border border-border-subtle bg-surface-white p-4 shadow-[var(--sw-shadow-sm)] lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-3">
          <SectionHeader
            eyebrow="Live Execution"
            title="Simulation Control"
            subtitle="One active task per robot · safe cell-by-cell coordination"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 lg:col-span-4">
          <SelectInput
            id="path-algorithm"
            label="Pathfinding"
            value={pathAlgorithm}
            disabled={running || controlBusy}
            onChange={(event) => {
              const value = event.target.value as PathAlgorithm;
              onChangeSimulationSession(null);
              setPathAlgorithm(value);
              onChangeMetrics({ ...metrics, pathAlgorithm: value });
            }}
            options={[
              { value: "ASTAR", label: "A* Search" },
              { value: "BFS", label: "Breadth-First Search" },
              { value: "DFS", label: "Depth-First Search" },
            ]}
          />
          <SelectInput
            id="allocation-algorithm"
            label="Task Allocation"
            value={allocationAlgorithm}
            disabled={running || controlBusy}
            onChange={(event) => {
              const value = event.target.value as AllocationAlgorithm;
              onChangeSimulationSession(null);
              setAllocationAlgorithm(value);
              onChangeMetrics({ ...metrics, allocationAlgorithm: value });
            }}
            options={[
              { value: "NEAREST", label: "Nearest Robot" },
              { value: "GA", label: "Genetic Algorithm" },
              { value: "PSO", label: "Particle Swarm Optimization" },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:col-span-5 lg:justify-end">
          {running ? (
            <SecondaryButton onClick={toggleSimulation} disabled={controlBusy} className="px-3 py-2">
              <Pause className="h-4 w-4" /> Pause
            </SecondaryButton>
          ) : (
            <PrimaryButton onClick={toggleSimulation} disabled={controlBusy || simulationSession?.status === "COMPLETED"} className="px-3 py-2">
              <Play className="h-4 w-4" /> {controlBusy ? "Working…" : simulationSession?.status === "COMPLETED" ? "Completed" : simulationSession ? "Resume Simulation" : "Start Simulation"}
            </PrimaryButton>
          )}
          <SecondaryButton onClick={singleStep} disabled={controlBusy || simulationSession?.status === "COMPLETED"} className="px-3 py-2">
            <StepForward className="h-4 w-4" /> Step
          </SecondaryButton>
          <SecondaryButton onClick={resetRun} disabled={controlBusy} className="px-3 py-2">
            <RotateCcw className="h-4 w-4" /> Reset Run
          </SecondaryButton>
          <StatusBadge label={simulationSession?.status ?? "READY"} tone={running ? "success" : simulationSession?.status === "STALLED" ? "warning" : "neutral"} />
          <SecondaryButton onClick={onOpenAddTask} disabled={running || controlBusy} className="px-3 py-2">
            <Plus className="h-4 w-4" /> Add Task
          </SecondaryButton>
          <div className="w-36">
            <SelectInput
              id="simulation-speed"
              label="Simulation speed"
              value={String(speedMs)}
              onChange={(event) => {
                speedCustomized.current = true;
                setSpeedMs(Number(event.target.value));
              }}
              options={[
                { value: "250", label: "Fast" },
                { value: "520", label: "Normal" },
                { value: "1100", label: "Slow" },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:col-span-12">
          {[
            ["Ticks", metrics.ticks],
            ["Distance", `${metrics.distance} cells`],
            ["Collision holds", metrics.collisionsAvoided],
            ["Path searches", metrics.pathSearches],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border-subtle bg-surface-gray px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">{label}</div>
              <div className="mt-0.5 font-mono text-sm font-bold text-text-main">{value}</div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-12 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
          <span>{tasks.filter((task) => task.status === "Pending").length} queued</span>
          <span>·</span>
          <span>{tasks.filter((task) => task.status === "Assigned" || task.status === "In Progress").length} active</span>
          <span>·</span>
          <span>{tasks.filter((task) => task.status === "Completed").length} delivered</span>
          <span className="ml-auto font-medium">Activity: {activity[0] ?? "Ready."}</span>
        </div>
        <div className="lg:col-span-12 rounded-lg border border-border-subtle bg-surface-gray p-3">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Simulation event log</h3>
          <ul className="mt-2 grid max-h-28 grid-cols-1 gap-x-4 gap-y-1 overflow-y-auto text-[11px] sm:grid-cols-2">
            {activity.length ? activity.slice(0, 10).map((entry, index) => (
              <li key={`${index}-${entry}`} className={/waiting|blocked|occupied|reserved/i.test(entry) ? "text-red-700" : /completed|delivered/i.test(entry) ? "text-green-700" : "text-text-secondary"}>{entry}</li>
            )) : <li className="text-text-muted">Simulation events will appear here.</li>}
          </ul>
        </div>
      </section>

      {feedback && (
        <NotificationBanner
          tone={feedback.tone}
          title={feedback.title}
          description={feedback.description}
          action={
            <SecondaryButton
              onClick={() => setFeedback(null)}
              className="px-3 py-1"
            >
              Dismiss
            </SecondaryButton>
          }
        />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <WarehouseCanvas
            grid={grid}
            activeTool={selectingPathGoal ? "SELECT" : activeTool}
            showGrid={showGrid}
            selectedCell={selectedCell}
            paths={paths}
            searchOverlay={searchOverlay}
            onSelectCell={handleCanvasSelection}
            onCellAction={handleCellAction}
          />
        </div>

        <div className="xl:col-span-4">
          <WarehouseInfoPanel
            stats={stats}
            selectedDetails={selectedDetails}
          />
        </div>
      </div>
    </PageContainer>
  );
}
