import { useEffect, useMemo, useRef, useState } from "react";
import { AddTaskModal } from "./components/dashboard/AddTaskModal";
import { AlgorithmOverviewSection } from "./components/dashboard/AlgorithmOverviewSection";
import { RobotStatusPanel } from "./components/dashboard/RobotStatusPanel";
import { TaskManagementPanel } from "./components/dashboard/TaskManagementPanel";
import { Footer } from "./components/layout/Footer";
import { Sidebar } from "./components/layout/Sidebar";
import { TopNav } from "./components/layout/TopNav";
import { PageContainer } from "./components/ui";
import {
  AI_ALGORITHMS,
  INITIAL_DEMO_TASKS,
  NAV_ITEMS,
} from "./data/demoData";
import { useHealthCheck } from "./hooks/useHealthCheck";
import { OverviewPage } from "./pages/OverviewPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { WarehouseSimulationPage } from "./pages/WarehouseSimulationPage";
import {
  controlSimulation,
  createWarehouseTask,
  deleteWarehouseTask,
  initializeTaskQueue,
  updateWarehouseTask,
} from "./services/api";
import { createDefaultWarehouse, type SimulationMetrics, type WarehouseGridData } from "./simulation";
import type { CreateTaskInput, NavPageId, SimulationSnapshot, WarehouseTask } from "./types";

function formatNextTaskId(tasks: WarehouseTask[]): string {
  const maxNumber = tasks.reduce((highest, task) => {
    const match = /^TSK-(\d+)$/.exec(task.id);
    if (!match) return highest;
    const parsed = Number.parseInt(match[1], 10);
    return Number.isNaN(parsed) ? highest : Math.max(highest, parsed);
  }, 100);

  return `TSK-${maxNumber + 1}`;
}

export function App() {
  const health = useHealthCheck();

  const [activePage, setActivePage] = useState<NavPageId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WarehouseTask | null>(null);

  const [tasks, setTasks] = useState<WarehouseTask[]>(INITIAL_DEMO_TASKS);
  const taskQueueInitialization = useRef<Promise<WarehouseTask[]> | null>(null);
  const [simulationSession, setSimulationSession] = useState<SimulationSnapshot | null>(null);
  const [warehouseGrid, setWarehouseGrid] = useState<WarehouseGridData>(() =>
    createDefaultWarehouse(),
  );
  const [simulationMetrics, setSimulationMetrics] = useState<SimulationMetrics>({
    ticks: 0,
    distance: 0,
    collisionsAvoided: 0,
    pathSearches: 0,
    completedTasks: 0,
    pathAlgorithm: "ASTAR",
    allocationAlgorithm: "GA",
  });
  const robots = useMemo(
    () => warehouseGrid.robots.map((robot) => ({
      id: robot.id,
      model: "SwarmWare AMR",
      status: robot.status === "AVAILABLE"
        ? "Available" as const
        : robot.status === "OFFLINE"
          ? "Offline" as const
          : robot.status === "CHARGING"
            ? "Charging" as const
            : "Busy" as const,
      battery: robot.battery,
      currentTaskId: robot.currentTaskId,
      position: { x: robot.col, y: robot.row },
      zone: `Row ${robot.row + 1} · ${robot.col < warehouseGrid.cols / 2 ? "Inbound" : "Outbound"}`,
    })),
    [warehouseGrid],
  );

  useEffect(() => {
    let mounted = true;
    const initialization = initializeTaskQueue(INITIAL_DEMO_TASKS);
    taskQueueInitialization.current = initialization;
    void initialization.then((storedTasks) => {
      if (mounted) setTasks(storedTasks);
    }).catch(() => {
      if (taskQueueInitialization.current === initialization) {
        taskQueueInitialization.current = null;
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const ensureTaskQueueInitialized = async () => {
    if (!taskQueueInitialization.current) {
      taskQueueInitialization.current = initializeTaskQueue(INITIAL_DEMO_TASKS);
    }
    try {
      await taskQueueInitialization.current;
    } catch (cause) {
      taskQueueInitialization.current = null;
      throw cause;
    }
  };

  const currentNavItem = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activePage) ?? NAV_ITEMS[0],
    [activePage],
  );

  const handleOpenAddTask = () => {
    setEditingTask(null);
    setIsTaskModalOpen(true);
  };

  const discardSimulationSession = () => {
    if (simulationSession?.status === "RUNNING") {
      void controlSimulation("pause", simulationSession.simulation_id).catch(() => undefined);
    }
    setSimulationSession(null);
  };

  const handleSimulationSessionChange = (nextSession: SimulationSnapshot | null) => {
    if (nextSession === null) {
      discardSimulationSession();
    } else {
      setSimulationSession(nextSession);
    }
  };

  const handleOpenEditTask = (task: WarehouseTask) => {
    setEditingTask(task);
    setIsTaskModalOpen(true);
  };

  const handleCloseTaskModal = () => {
    setIsTaskModalOpen(false);
    setEditingTask(null);
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    await ensureTaskQueueInitialized();
    const now = new Date();
    const createdAt = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const newTask: WarehouseTask = {
      id: formatNextTaskId(tasks),
      pickupLocation: input.pickupLocation,
      dropOffLocation: input.dropOffLocation,
      priority: input.priority,
      status: "Pending",
      assignedRobotId: null,
      createdAt,
    };

    const savedTask = await createWarehouseTask(newTask);
    discardSimulationSession();
    setTasks((prev) => [savedTask, ...prev.filter((task) => task.id !== savedTask.id)]);
  };

  const handleUpdateTask = async (taskId: string, input: CreateTaskInput) => {
    await ensureTaskQueueInitialized();
    const savedTask = await updateWarehouseTask(taskId, input);
    discardSimulationSession();
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId ? savedTask : task,
      ),
    );
  };

  const handleDeleteTask = async (task: WarehouseTask) => {
    await ensureTaskQueueInitialized();
    const result = await deleteWarehouseTask(task.id, simulationSession?.simulation_id);
    setTasks(result.tasks);
    if (result.simulation) {
      const snapshot = result.simulation;
      setSimulationSession(snapshot);
      setSimulationMetrics({
        ticks: snapshot.tick,
        distance: snapshot.distance_travelled,
        collisionsAvoided: snapshot.collision_holds,
        pathSearches: snapshot.path_searches,
        completedTasks: snapshot.completed_task_count,
        pathAlgorithm: snapshot.pathfinding_algorithm.toUpperCase() as SimulationMetrics["pathAlgorithm"],
        allocationAlgorithm: snapshot.allocation_algorithm,
      });
    }
  };

  const renderPageContent = () => {
    switch (activePage) {
      case "overview":
        return (
          <OverviewPage
            robots={robots}
            tasks={tasks}
            algorithms={AI_ALGORITHMS}
            warehouseGrid={warehouseGrid}
            simulationSession={simulationSession}
            onOpenWarehouseSimulation={() => setActivePage("simulation")}
            onNavigateAlgorithms={() => setActivePage("algorithms")}
            onNavigateAnalytics={() => setActivePage("analytics")}
          />
        );

      case "simulation":
        return (
          <WarehouseSimulationPage
            grid={warehouseGrid}
            onChangeGrid={setWarehouseGrid}
            tasks={tasks}
            onChangeTasks={setTasks}
            metrics={simulationMetrics}
            onChangeMetrics={setSimulationMetrics}
            simulationSession={simulationSession}
            onChangeSimulationSession={handleSimulationSessionChange}
            onOpenAddTask={handleOpenAddTask}
          />
        );

      case "robots":
        return (
          <PageContainer>
            <RobotStatusPanel robots={robots} />
          </PageContainer>
        );

      case "tasks":
        return (
          <PageContainer>
            <TaskManagementPanel
              tasks={tasks}
              onOpenAddTask={handleOpenAddTask}
              onEditTask={handleOpenEditTask}
              onDeleteTask={handleDeleteTask}
            />
          </PageContainer>
        );

      case "algorithms":
        return (
          <PageContainer>
            <AlgorithmOverviewSection algorithms={AI_ALGORITHMS} />
          </PageContainer>
        );

      case "analytics":
        return (
          <AnalyticsPage grid={warehouseGrid} tasks={tasks} metrics={simulationMetrics} simulationSession={simulationSession} />
        );

      case "settings":
        return <SettingsPage health={health} />;
    }
  };

  return (
    <div className="flex min-h-screen bg-surface-gray text-text-main">
      <Sidebar
        items={NAV_ITEMS}
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onSelectPage={setActivePage}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNav
          currentPage={currentNavItem}
          health={health}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigateToOverview={() => setActivePage("overview")}
          onNavigateToSettings={() => setActivePage("settings")}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {renderPageContent()}
        </main>

        <Footer />
      </div>

      <AddTaskModal
        isOpen={isTaskModalOpen}
        editingTask={editingTask}
        onClose={handleCloseTaskModal}
        onCreateTask={handleCreateTask}
        onUpdateTask={handleUpdateTask}
        pickupLocations={warehouseGrid.pickupPoints}
        dropOffLocations={warehouseGrid.dropoffPoints}
      />
    </div>
  );
}

export default App;
