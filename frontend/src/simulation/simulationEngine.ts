import type { TaskPriority, WarehouseTask } from "../types";
import type {
  WarehouseCoord,
  WarehouseGridData,
  WarehouseRobot,
} from "./warehouseTypes";
import { isWalkableCell } from "./WarehouseGrid";

export type PathAlgorithm = "ASTAR" | "BFS" | "DFS";
export type AllocationAlgorithm = "NEAREST" | "GA" | "PSO";

export interface RobotPath {
  robotId: string;
  points: WarehouseCoord[];
  color: string;
}

export interface SimulationStepResult {
  grid: WarehouseGridData;
  tasks: WarehouseTask[];
  moved: number;
  collisionsAvoided: number;
  completedTaskIds: string[];
  events: string[];
  pathsCalculated: number;
}

export interface SimulationMetrics {
  ticks: number;
  distance: number;
  collisionsAvoided: number;
  pathSearches: number;
  completedTasks: number;
  pathAlgorithm: PathAlgorithm;
  allocationAlgorithm: AllocationAlgorithm;
}

export interface PathBenchmarkResult {
  algorithm: PathAlgorithm;
  totalDistance: number;
  reachableTasks: number;
  totalTasks: number;
  planningMs: number;
}

export interface AllocationBenchmarkResult {
  algorithm: AllocationAlgorithm;
  estimatedCost: number;
  assignments: number;
  planningMs: number;
}

const DIRECTIONS: WarehouseCoord[] = [
  { row: -1, col: 0 },
  { row: 0, col: 1 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
];

const PRIORITY_SCORE: Record<TaskPriority, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

function key(point: WarehouseCoord): string {
  return `${point.row}:${point.col}`;
}

function samePoint(a: WarehouseCoord, b: WarehouseCoord): boolean {
  return a.row === b.row && a.col === b.col;
}

function manhattan(a: WarehouseCoord, b: WarehouseCoord): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function neighbors(grid: WarehouseGridData, point: WarehouseCoord) {
  return DIRECTIONS.map((dir) => ({ row: point.row + dir.row, col: point.col + dir.col }))
    .filter((next) =>
      next.row >= 0 && next.row < grid.rows && next.col >= 0 && next.col < grid.cols &&
      isWalkableCell(grid.cells[next.row][next.col]),
    );
}

function reconstructPath(
  parent: Map<string, string>,
  start: WarehouseCoord,
  goal: WarehouseCoord,
): WarehouseCoord[] {
  const result = [goal];
  let cursor = key(goal);
  while (cursor !== key(start)) {
    const previous = parent.get(cursor);
    if (!previous) return [];
    const [row, col] = previous.split(":").map(Number);
    result.push({ row, col });
    cursor = previous;
  }
  return result.reverse();
}

export function findWarehousePath(
  grid: WarehouseGridData,
  start: WarehouseCoord,
  goal: WarehouseCoord,
  algorithm: PathAlgorithm,
  occupiedPositions: ReadonlySet<string> = new Set(),
): WarehouseCoord[] {
  if (samePoint(start, goal)) return [start];
  if (!neighbors(grid, goal).length && !isWalkableCell(grid.cells[goal.row]?.[goal.col] ?? "OBSTACLE")) {
    return [];
  }

  const startKey = key(start);
  const goalKey = key(goal);
  const parent = new Map<string, string>();
  const visited = new Set<string>([startKey]);
  const getNeighbors = (point: WarehouseCoord) => neighbors(grid, point).filter((next) =>
    key(next) === startKey || !occupiedPositions.has(key(next)),
  );

  if (algorithm === "DFS") {
    const stack = [start];
    while (stack.length) {
      const current = stack.pop()!;
      if (key(current) === goalKey) return reconstructPath(parent, start, goal);
      for (const next of getNeighbors(current)) {
        const nextKey = key(next);
        if (visited.has(nextKey)) continue;
        visited.add(nextKey);
        parent.set(nextKey, key(current));
        stack.push(next);
      }
    }
    return [];
  }

  if (algorithm === "BFS") {
    const queue = [start];
    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      for (const next of getNeighbors(current)) {
        const nextKey = key(next);
        if (visited.has(nextKey)) continue;
        visited.add(nextKey);
        parent.set(nextKey, key(current));
        if (nextKey === goalKey) return reconstructPath(parent, start, goal);
        queue.push(next);
      }
    }
    return [];
  }

  const open = [start];
  const gScore = new Map<string, number>([[startKey, 0]]);
  const closed = new Set<string>();
  while (open.length) {
    open.sort((a, b) => {
      const scoreA = (gScore.get(key(a)) ?? Infinity) + manhattan(a, goal);
      const scoreB = (gScore.get(key(b)) ?? Infinity) + manhattan(b, goal);
      return scoreA - scoreB;
    });
    const current = open.shift()!;
    const currentKey = key(current);
    if (currentKey === goalKey) return reconstructPath(parent, start, goal);
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);

    for (const next of getNeighbors(current)) {
      const nextKey = key(next);
      const tentative = (gScore.get(currentKey) ?? Infinity) + 1;
      if (tentative >= (gScore.get(nextKey) ?? Infinity)) continue;
      parent.set(nextKey, currentKey);
      gScore.set(nextKey, tentative);
      if (!closed.has(nextKey)) open.push(next);
    }
  }
  return [];
}

function locateTaskStation(grid: WarehouseGridData, task: WarehouseTask, pickup: boolean) {
  const stationId = pickup ? task.pickupLocation : task.dropOffLocation;
  const stations = pickup ? grid.pickupPoints : grid.dropoffPoints;
  return stations.find((station) => station.id === stationId) ?? null;
}

function destinationForTask(grid: WarehouseGridData, task: WarehouseTask) {
  return task.status === "Assigned"
    ? locateTaskStation(grid, task, true)
    : locateTaskStation(grid, task, false);
}

export function getRobotPaths(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
  algorithm: PathAlgorithm,
): RobotPath[] {
  const occupied = new Set(grid.robots.map(key));
  return grid.robots.flatMap((robot) => {
    if (!robot.currentTaskId) return [];
    const task = tasks.find((entry) => entry.id === robot.currentTaskId);
    if (!task || task.status === "Completed") return [];
    if (robot.plannedPath) {
      return robot.plannedPath.length > 1 ? [{
        robotId: robot.id,
        points: robot.plannedPath,
        color: robot.motionState === "Waiting" || robot.motionState === "Blocked"
          ? "#DC2626"
          : "#F97316",
      }] : [];
    }
    const destination = destinationForTask(grid, task);
    if (!destination) return [];
    const otherOccupied = new Set(occupied);
    otherOccupied.delete(key(robot));
    const points = findWarehousePath(grid, robot, destination, algorithm, otherOccupied);
    return points.length > 1
      ? [{ robotId: robot.id, points, color: "#F97316" }]
      : [];
  });
}

export function benchmarkPathfinding(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
): PathBenchmarkResult[] {
  const algorithms: PathAlgorithm[] = ["ASTAR", "BFS", "DFS"];
  const activeTasks = tasks.filter((task) => task.status !== "Completed" && task.status !== "Failed");
  return algorithms.map((algorithm) => {
    const startedAt = performance.now();
    let totalDistance = 0;
    let reachableTasks = 0;
    for (const task of activeTasks) {
      const pickup = locateTaskStation(grid, task, true);
      const dropoff = locateTaskStation(grid, task, false);
      if (!dropoff || (task.status !== "In Progress" && !pickup) || !grid.robots.length) continue;
      const candidates = task.assignedRobotId
        ? grid.robots.filter((robot) => robot.id === task.assignedRobotId)
        : grid.robots;
      let shortestDistance = Infinity;
      for (const robot of candidates) {
        if (task.status === "In Progress") {
          const delivery = findWarehousePath(grid, robot, dropoff, algorithm);
          if (delivery.length) shortestDistance = Math.min(shortestDistance, delivery.length - 1);
          continue;
        }
        if (!pickup) continue;
        const toPickup = findWarehousePath(grid, robot, pickup, algorithm);
        const delivery = findWarehousePath(grid, pickup, dropoff, algorithm);
        if (!toPickup.length || !delivery.length) continue;
        shortestDistance = Math.min(shortestDistance, toPickup.length + delivery.length - 2);
      }
      if (Number.isFinite(shortestDistance)) {
        totalDistance += shortestDistance;
        reachableTasks += 1;
      }
    }
    return {
      algorithm,
      totalDistance,
      reachableTasks,
      totalTasks: activeTasks.length,
      planningMs: performance.now() - startedAt,
    };
  });
}

function assignmentCost(
  grid: WarehouseGridData,
  robot: WarehouseRobot,
  task: WarehouseTask,
  algorithm: PathAlgorithm,
): number {
  const pickup = locateTaskStation(grid, task, true);
  const dropoff = locateTaskStation(grid, task, false);
  if (!pickup || !dropoff) return 1_000_000;
  const toPickup = findWarehousePath(grid, robot, pickup, algorithm);
  const delivery = findWarehousePath(grid, pickup, dropoff, algorithm);
  if (!toPickup.length || !delivery.length) return 1_000_000;
  return toPickup.length + delivery.length - 2 - PRIORITY_SCORE[task.priority] * 1.5;
}

function shuffled<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function solutionCost(
  solution: number[],
  robots: WarehouseRobot[],
  costs: number[][],
): number {
  return robots.slice(0, solution.length).reduce((sum, _robot, index) => {
    const taskIndex = solution[index];
    return sum + costs[index][taskIndex];
  }, 0);
}

function geneticAssignment(robots: WarehouseRobot[], tasks: WarehouseTask[], costs: number[][]): number[] {
  const populationSize = 24;
  let population = Array.from({ length: populationSize }, () => shuffled(tasks.map((_, index) => index)));
  let best = population[0];
  const score = (solution: number[]) => solutionCost(solution, robots, costs);

  for (let generation = 0; generation < 32; generation += 1) {
    population.sort((a, b) => score(a) - score(b));
    if (score(population[0]) < score(best)) best = population[0];
    const next = population.slice(0, 4);
    while (next.length < populationSize) {
      const parentA = population[Math.floor(Math.random() * 10)];
      const parentB = population[Math.floor(Math.random() * 10)];
      const cut = Math.max(1, Math.floor(Math.random() * Math.min(robots.length, tasks.length)));
      const prefix = parentA.slice(0, cut);
      const child = [...prefix, ...parentB.filter((item) => !prefix.includes(item))];
      if (Math.random() < 0.28 && child.length > 1) {
        const first = Math.floor(Math.random() * child.length);
        const second = Math.floor(Math.random() * child.length);
        [child[first], child[second]] = [child[second], child[first]];
      }
      next.push(child);
    }
    population = next;
  }
  return best;
}

function particleSwarmAssignment(robots: WarehouseRobot[], tasks: WarehouseTask[], costs: number[][]): number[] {
  const count = 18;
  const particles = Array.from({ length: count }, () => ({
    position: shuffled(tasks.map((_, index) => index)),
    best: [] as number[],
  }));
  particles.forEach((particle) => { particle.best = [...particle.position]; });
  const score = (solution: number[]) => solutionCost(solution, robots, costs);
  let globalBest = [...particles[0].position];

  for (let iteration = 0; iteration < 28; iteration += 1) {
    for (const particle of particles) {
      if (score(particle.position) < score(particle.best)) particle.best = [...particle.position];
      if (score(particle.best) < score(globalBest)) globalBest = [...particle.best];
      for (const attractor of [particle.best, globalBest]) {
        for (let index = 0; index < Math.min(robots.length, tasks.length); index += 1) {
          if (particle.position[index] === attractor[index] || Math.random() > 0.36) continue;
          const swapIndex = particle.position.indexOf(attractor[index]);
          [particle.position[index], particle.position[swapIndex]] = [particle.position[swapIndex], particle.position[index]];
        }
      }
      if (Math.random() < 0.18 && particle.position.length > 1) {
        const first = Math.floor(Math.random() * particle.position.length);
        const second = Math.floor(Math.random() * particle.position.length);
        [particle.position[first], particle.position[second]] = [particle.position[second], particle.position[first]];
      }
    }
  }
  return globalBest;
}

function allocateTasks(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
  pathAlgorithm: PathAlgorithm,
  allocation: AllocationAlgorithm,
): { grid: WarehouseGridData; tasks: WarehouseTask[]; events: string[]; pathsCalculated: number } {
  const robots = grid.robots.filter((robot) => robot.status === "AVAILABLE" && !robot.currentTaskId);
  const pending = tasks
    .filter((task) => task.status === "Pending")
    .sort((a, b) => PRIORITY_SCORE[b.priority] - PRIORITY_SCORE[a.priority] || a.id.localeCompare(b.id));
  if (!robots.length || !pending.length) return { grid, tasks, events: [], pathsCalculated: 0 };

  const costs = robots.map((robot) => pending.map((task) => assignmentCost(grid, robot, task, pathAlgorithm)));
  const pathsCalculated = robots.length * pending.length * 2;
  let assignments: number[] = [];

  if (allocation === "GA") assignments = geneticAssignment(robots, pending, costs);
  else if (allocation === "PSO") assignments = particleSwarmAssignment(robots, pending, costs);
  else {
    const freeRobots = [...robots];
    const freeTasks = pending.map((_, index) => index);
    while (freeRobots.length && freeTasks.length) {
      let bestPair = { robotIndex: 0, taskIndex: freeTasks[0], cost: Infinity };
      freeRobots.forEach((robot, robotIndex) => freeTasks.forEach((taskIndex) => {
        const cost = costs[robots.indexOf(robot)][taskIndex];
        if (cost < bestPair.cost) bestPair = { robotIndex, taskIndex, cost };
      }));
      const robot = freeRobots.splice(bestPair.robotIndex, 1)[0];
      assignments[robots.indexOf(robot)] = bestPair.taskIndex;
      freeTasks.splice(freeTasks.indexOf(bestPair.taskIndex), 1);
    }
  }

  const robotAssignments = new Map<string, string>();
  robots.forEach((robot, index) => {
    const taskIndex = assignments[index];
    if (taskIndex !== undefined && pending[taskIndex] && costs[index][taskIndex] < 1_000_000) {
      robotAssignments.set(robot.id, pending[taskIndex].id);
    }
  });
  if (!robotAssignments.size) return { grid, tasks, events: [], pathsCalculated };

  const nextGrid = {
    ...grid,
    robots: grid.robots.map((robot) => {
      const taskId = robotAssignments.get(robot.id);
      return taskId ? { ...robot, status: "BUSY" as const, currentTaskId: taskId } : robot;
    }),
  };
  const nextTasks = tasks.map((task) => {
    const assigned = [...robotAssignments.entries()].find(([, taskId]) => taskId === task.id);
    return assigned ? { ...task, status: "Assigned" as const, assignedRobotId: assigned[0] } : task;
  });
  const events = [...robotAssignments.entries()].map(([robotId, taskId]) => `${robotId} assigned ${taskId}.`);
  return { grid: nextGrid, tasks: nextTasks, events, pathsCalculated };
}

export function benchmarkTaskAllocation(
  grid: WarehouseGridData,
  tasks: WarehouseTask[],
  pathAlgorithm: PathAlgorithm,
): AllocationBenchmarkResult[] {
  const algorithms: AllocationAlgorithm[] = ["NEAREST", "GA", "PSO"];
  const benchmarkTasks = tasks
    .filter((task) => task.status === "Pending")
    .sort((a, b) => PRIORITY_SCORE[b.priority] - PRIORITY_SCORE[a.priority] || a.id.localeCompare(b.id))
    .slice(0, 40);
  return algorithms.map((algorithm) => {
    const startedAt = performance.now();
    const result = allocateTasks(grid, benchmarkTasks, pathAlgorithm, algorithm);
    const assignments = result.tasks.filter((task) =>
      benchmarkTasks.some((candidate) => candidate.id === task.id && candidate.status === "Pending") &&
      task.status === "Assigned",
    );
    const estimatedCost = assignments.reduce((sum, task) => {
      const robot = grid.robots.find((candidate) => candidate.id === task.assignedRobotId);
      return robot ? sum + assignmentCost(grid, robot, task, pathAlgorithm) : sum;
    }, 0);
    return {
      algorithm,
      estimatedCost,
      assignments: assignments.length,
      planningMs: performance.now() - startedAt,
    };
  });
}

export function stepSimulation(
  startingGrid: WarehouseGridData,
  startingTasks: WarehouseTask[],
  pathAlgorithm: PathAlgorithm,
  allocation: AllocationAlgorithm,
): SimulationStepResult {
  let grid = startingGrid;
  let tasks = startingTasks.map((task) => {
    const isActive = task.status === "Assigned" || task.status === "In Progress";
    const robotStillOwnsTask = startingGrid.robots.some((robot) => robot.currentTaskId === task.id);
    return isActive && !robotStillOwnsTask
      ? { ...task, status: "Pending" as const, assignedRobotId: null }
      : task;
  });
  grid = {
    ...startingGrid,
    robots: startingGrid.robots.map((robot) => {
      if (!robot.currentTaskId) return robot;
      const task = tasks.find((entry) => entry.id === robot.currentTaskId);
      if (!task || task.status === "Pending" || task.status === "Completed" || task.status === "Failed" || task.assignedRobotId !== robot.id) {
        return { ...robot, status: "AVAILABLE" as const, currentTaskId: null };
      }
      return robot;
    }),
  };
  let events: string[] = [];
  let pathsCalculated = 0;
  let collisionsAvoided = 0;
  let moved = 0;
  const completedTaskIds: string[] = [];

  const dispatch = allocateTasks(grid, tasks, pathAlgorithm, allocation);
  grid = dispatch.grid;
  tasks = dispatch.tasks;
  events.push(...dispatch.events);
  pathsCalculated += dispatch.pathsCalculated;

  // Process arrivals before movement so pickup/drop-off actions happen at the station cell.
  const nextTasks = [...tasks];
  const nextRobots = [...grid.robots];
  grid.robots.forEach((robot, index) => {
    if (!robot.currentTaskId) return;
    const taskIndex = nextTasks.findIndex((task) => task.id === robot.currentTaskId);
    if (taskIndex < 0) return;
    const task = nextTasks[taskIndex];
    const destination = destinationForTask(grid, task);
    if (!destination || !samePoint(robot, destination)) return;

    if (task.status === "Assigned") {
      nextTasks[taskIndex] = { ...task, status: "In Progress" };
      events.push(`${robot.id} picked up ${task.id}.`);
    } else if (task.status === "In Progress") {
      nextTasks[taskIndex] = { ...task, status: "Completed" };
      nextRobots[index] = { ...robot, status: "AVAILABLE", currentTaskId: null };
      completedTaskIds.push(task.id);
      events.push(`${robot.id} delivered ${task.id}.`);
    }
  });
  tasks = nextTasks;
  grid = { ...grid, robots: nextRobots };

  // A robot freed by a delivery can receive its next queued task immediately.
  const secondDispatch = allocateTasks(grid, tasks, pathAlgorithm, allocation);
  grid = secondDispatch.grid;
  tasks = secondDispatch.tasks;
  events.push(...secondDispatch.events);
  pathsCalculated += secondDispatch.pathsCalculated;

  const proposals = new Map<string, WarehouseCoord>();
  for (const robot of grid.robots) {
    if (!robot.currentTaskId) continue;
    const task = tasks.find((entry) => entry.id === robot.currentTaskId);
    if (!task) continue;
    const destination = destinationForTask(grid, task);
    if (!destination || samePoint(robot, destination)) continue;
    const occupied = new Set(grid.robots.filter((candidate) => candidate.id !== robot.id).map(key));
    const route = findWarehousePath(grid, robot, destination, pathAlgorithm, occupied);
    pathsCalculated += 1;
    if (route.length > 1) proposals.set(robot.id, route[1]);
  }

  // Keep only one move into each destination, then allow move chains that end in an empty cell.
  const winners = new Map<string, WarehouseCoord>();
  const taken = new Set<string>();
  const orderedRobots = [...grid.robots].sort((a, b) => a.id.localeCompare(b.id));
  for (const robot of orderedRobots) {
    const destination = proposals.get(robot.id);
    if (!destination) continue;
    if (taken.has(key(destination))) {
      collisionsAvoided += 1;
      continue;
    }
    taken.add(key(destination));
    winners.set(robot.id, destination);
  }

  const originalOccupants = new Map(grid.robots.map((robot) => [key(robot), robot.id]));
  const accepted = new Set<string>();
  for (const [robotId, destination] of winners) {
    if (!originalOccupants.has(key(destination))) accepted.add(robotId);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [robotId, destination] of winners) {
      if (accepted.has(robotId)) continue;
      const occupant = originalOccupants.get(key(destination));
      if (occupant && accepted.has(occupant)) {
        accepted.add(robotId);
        changed = true;
      }
    }
  }

  for (const [robotId] of winners) {
    if (!accepted.has(robotId)) {
      collisionsAvoided += 1;
      continue;
    }
    moved += 1;
  }

  if (moved) {
    const movedGridRobots = grid.robots.map((robot) => {
      const destination = accepted.has(robot.id) ? winners.get(robot.id) : null;
      return destination ? { ...robot, row: destination.row, col: destination.col } : robot;
    });
    const cells = grid.cells.map((row) => [...row]);
    for (const robot of grid.robots) {
      if (cells[robot.row][robot.col] === "ROBOT") cells[robot.row][robot.col] = "EMPTY";
    }
    for (const robot of movedGridRobots) {
      if (cells[robot.row][robot.col] === "EMPTY") cells[robot.row][robot.col] = "ROBOT";
    }
    grid = { ...grid, cells, robots: movedGridRobots };
  }

  return { grid, tasks, moved, collisionsAvoided, completedTaskIds, events, pathsCalculated };
}
