import type {
  AlgorithmInfo,
  NavItem,
  Robot,
  WarehousePreviewLayout,
  WarehouseTask,
} from "../types";

export const NAV_ITEMS: NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    subtitle: "Fleet telemetry, warehouse preview, and active task queue",
  },
  {
    id: "simulation",
    label: "Warehouse Simulation",
    subtitle: "Interactive 2D HTML Canvas warehouse grid and layout editor",
  },
  {
    id: "robots",
    label: "Robots",
    subtitle: "Autonomous mobile robot (AMR) fleet registry and status",
  },
  {
    id: "tasks",
    label: "Tasks",
    subtitle: "Warehouse pickup and drop-off delivery queue",
  },
  {
    id: "algorithms",
    label: "AI Algorithms",
    subtitle: "Pathfinding and swarm optimization planners",
  },
  {
    id: "analytics",
    label: "Analytics",
    subtitle: "Simulation performance metrics and algorithm comparisons",
  },
  {
    id: "settings",
    label: "Settings",
    subtitle: "Backend connectivity, environment configuration, and preferences",
  },
];

export const WAREHOUSE_LOCATIONS: string[] = [
  "Dock P-01 (North)",
  "Dock P-02 (West)",
  "Shelf A-01",
  "Shelf A-04",
  "Shelf B-02",
  "Shelf B-05",
  "Packing Bay D-01",
  "Packing Bay D-02",
  "Dispatch Gate D-03",
];

export const DEMO_ROBOTS: Robot[] = [
  {
    id: "AMR-01",
    model: "SW-Carrier X2",
    status: "Busy",
    battery: 84,
    currentTaskId: "TSK-101",
    position: { x: 4, y: 2 },
    zone: "Aisle A-West",
  },
  {
    id: "AMR-02",
    model: "SW-Carrier X2",
    status: "Available",
    battery: 92,
    currentTaskId: null,
    position: { x: 1, y: 4 },
    zone: "Staging North",
  },
  {
    id: "AMR-03",
    model: "SW-Carrier X2",
    status: "Busy",
    battery: 67,
    currentTaskId: "TSK-102",
    position: { x: 10, y: 5 },
    zone: "Aisle B-Central",
  },
  {
    id: "AMR-04",
    model: "SW-Carrier X1",
    status: "Charging",
    battery: 24,
    currentTaskId: null,
    position: { x: 1, y: 8 },
    zone: "Charging Bay C1",
  },
  {
    id: "AMR-05",
    model: "SW-Carrier X2",
    status: "Available",
    battery: 78,
    currentTaskId: null,
    position: { x: 7, y: 1 },
    zone: "Corridor North",
  },
  {
    id: "AMR-06",
    model: "SW-Carrier Pro",
    status: "Busy",
    battery: 58,
    currentTaskId: "TSK-103",
    position: { x: 13, y: 6 },
    zone: "Dispatch Corridor",
  },
  {
    id: "AMR-07",
    model: "SW-Carrier Pro",
    status: "Available",
    battery: 95,
    currentTaskId: null,
    position: { x: 7, y: 8 },
    zone: "Staging South",
  },
  {
    id: "AMR-08",
    model: "SW-Carrier X1",
    status: "Offline",
    battery: 12,
    currentTaskId: null,
    position: { x: 2, y: 8 },
    zone: "Charging Bay C2",
  },
];

export const INITIAL_DEMO_TASKS: WarehouseTask[] = [
  {
    id: "TSK-101",
    pickupLocation: "P-01",
    dropOffLocation: "D-01",
    priority: "High",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:12",
  },
  {
    id: "TSK-102",
    pickupLocation: "P-02",
    dropOffLocation: "D-02",
    priority: "Critical",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:18",
  },
  {
    id: "TSK-103",
    pickupLocation: "P-03",
    dropOffLocation: "D-03",
    priority: "Medium",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:24",
  },
  {
    id: "TSK-104",
    pickupLocation: "P-01",
    dropOffLocation: "D-02",
    priority: "High",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:31",
  },
  {
    id: "TSK-105",
    pickupLocation: "P-02",
    dropOffLocation: "D-01",
    priority: "Medium",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:35",
  },
  {
    id: "TSK-106",
    pickupLocation: "P-03",
    dropOffLocation: "D-01",
    priority: "Low",
    status: "Pending",
    assignedRobotId: null,
    createdAt: "09:40",
  },
];

export const AI_ALGORITHMS: AlgorithmInfo[] = [
  {
    id: "astar",
    name: "A* Search",
    category: "Pathfinding",
    description:
      "Finds a shortest path on the unweighted warehouse grid with Manhattan distance guiding the search.",
    status: "Implemented",
  },
  {
    id: "bfs",
    name: "BFS",
    category: "Pathfinding",
    description:
      "Breadth-First Search guaranteeing minimum-hop paths on uniform-cost warehouse grids as a deterministic baseline.",
    status: "Implemented",
  },
  {
    id: "dfs",
    name: "DFS",
    category: "Pathfinding",
    description:
      "Depth-First Search exploring branch corridors deeply for traversal comparison and algorithmic benchmarking against shortest-path planners.",
    status: "Implemented",
  },
  {
    id: "ga",
    name: "Genetic Algorithm",
    category: "Swarm Optimization",
    description:
      "Recommends one pending task per available robot using priority-adjusted route cost, workload balance, and a penalty for unassigned reachable tasks.",
    status: "Implemented",
  },
  {
    id: "pso",
    name: "Particle Swarm Optimization",
    category: "Swarm Optimization",
    description:
      "Searches the same task-allocation objective as GA with particle-swarm updates; recommendations do not move robots or account for live congestion.",
    status: "Implemented",
  },
];

export const STATIC_WAREHOUSE_LAYOUT: WarehousePreviewLayout = {
  columns: 16,
  rows: 10,
  shelves: [
    { id: "rack-a1", label: "RACK A1", x: 3, y: 2, width: 1, height: 3 },
    { id: "rack-a2", label: "RACK A2", x: 5, y: 2, width: 1, height: 3 },
    { id: "rack-b1", label: "RACK B1", x: 8, y: 2, width: 2, height: 2 },
    { id: "rack-b2", label: "RACK B2", x: 8, y: 5, width: 2, height: 2 },
    { id: "rack-c1", label: "RACK C1", x: 11, y: 2, width: 1, height: 3 },
    { id: "rack-c2", label: "RACK C2", x: 11, y: 6, width: 1, height: 2 },
  ],
  obstacles: [
    { x: 6, y: 6 },
    { x: 6, y: 7 },
    { x: 13, y: 3 },
  ],
  markers: [
    { id: "P1", label: "Dock P-01", type: "pickup", position: { x: 1, y: 1 } },
    { id: "P2", label: "Dock P-02", type: "pickup", position: { x: 0, y: 5 } },
    { id: "D1", label: "Bay D-01", type: "dropoff", position: { x: 14, y: 1 } },
    { id: "D2", label: "Bay D-02", type: "dropoff", position: { x: 14, y: 5 } },
    { id: "D3", label: "Gate D-03", type: "dropoff", position: { x: 14, y: 8 } },
    { id: "C1", label: "Charge C1", type: "charging", position: { x: 1, y: 8 } },
    { id: "C2", label: "Charge C2", type: "charging", position: { x: 2, y: 8 } },
  ],
};

export interface ProjectTeamMember {
  id: string;
  name: string;
  initials: string;
  accent: "orange" | "cyan";
}

export const PROJECT_TEAM_MEMBERS: ProjectTeamMember[] = [
  {
    id: "member-1",
    name: "Mohamed Sakr",
    initials: "MS",
    accent: "orange",
  },
  {
    id: "member-2",
    name: "Abdallah Abdin",
    initials: "AA",
    accent: "cyan",
  },
];

export const PROJECT_SUPERVISOR = {
  name: "Dr. Yasser elawady",
  role: "Project Supervisor",
} as const;

export const SYSTEM_NOTIFICATIONS = [
  {
    id: "notif-1",
    title: "Simulation Ready",
    detail: "Choose pathfinding and task-allocation algorithms from Warehouse Simulation.",
    time: "Ready",
  },
  {
    id: "notif-2",
    title: "Operational Rule Enforced",
    detail: "Each robot carries one active task. Queued work is dispatched as robots become available.",
    time: "Rule",
  },
  {
    id: "notif-3",
    title: "Collision Coordination",
    detail: "Conflicting moves are held until the target cell is clear.",
    time: "Safety",
  },
] as const;
