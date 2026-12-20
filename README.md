# SwarmWare AI

**Think Together. Move Smarter.**

An interactive 2D intelligent warehouse simulation platform where multiple autonomous robots coordinate and execute delivery tasks.

> **Core Operational Rule:** Each robot can execute **only one task at a time**. Upon completing its current task, the robot becomes available and automatically receives the next queued task.

---

## Screenshots

### Overview dashboard

![SwarmWare AI overview dashboard](docs/screenshots/overview-dashboard.png)

### AI algorithms

![Implemented pathfinding and task-allocation algorithms](docs/screenshots/ai-algorithms.png)

### Warehouse simulation

![Warehouse simulation with robot routes and grid metrics](docs/screenshots/warehouse-simulation.png)

---

## Current Status

The frontend includes an interactive warehouse editor and a multi-robot simulation. Phase 04 pathfinding is calculated by the FastAPI backend:
- BFS, DFS, and A* run on the current editable warehouse grid
- Search traces return visited and expanded cells for step-by-step canvas visualization
- Users can compare actual path length, search counts, and execution time on one start/goal pair
- Search rejects blocked or out-of-bounds coordinates and reports unreachable goals
- Existing robot, task, editor, and simulation views remain available

The pathfinding API is `POST /api/v1/pathfinding/find`. The backend also provides health-check endpoints. The warehouse editor and task definitions remain in browser memory; active simulation sessions are kept in backend memory and are cleared when the backend restarts.

Phase 05 adds independent task-allocation recommendations to Simulation Analytics:
- GA and discrete PSO use A* to calculate each eligible robot's route to a task's pickup and drop-off points; each recommendation assigns at most one task per available robot
- Only available robots without a current task and tasks with `Pending` status are eligible; each robot and task can appear at most once
- When available robots exist, tasks unreachable from all of them are reported; the API returns assignments, route-cost, workload, fitness-history, and timing metrics
- The UI can run either optimizer or compare both on the same warehouse snapshot; recommendations do not alter tasks or move robots

Optimization endpoints are `POST /api/v1/optimization/ga`, `POST /api/v1/optimization/pso`, and `POST /api/v1/optimization/compare`. They accept the current warehouse grid, pickup/drop-off stations, robot state, task list, and optimizer parameters. See `/docs` for the request and response schemas.

Phase 06 runs synchronized movement on the backend. It dispatches pending tasks with the selected allocator, plans each leg with the selected existing search algorithm (A* by default), reserves destinations per tick, rejects duplicate-cell moves and position swaps, and retries blocked routes. The simulation page sends every step to the backend and renders the returned robot positions, paths, reservations, task states, metrics, and event log. A robot that blocks a requested cell can yield to a free neighboring cell; repeated unresolved blocks pause the run as `STALLED`.

Simulation endpoints are `POST /api/v1/simulation/start`, `/pause`, `/resume`, `/step`, and `/reset`, plus `GET /api/v1/simulation/state?simulation_id=...`. Reset restores the warehouse and tasks captured when that session started. Sessions are in-memory for this prototype and do not survive a backend restart.

Phase 07 adds measured analytics to each simulation run. The backend records a scenario ID, a unique run ID, per-tick completion/distance/waiting data, task timing for deliveries assigned during the run, per-robot busy/wait/blocked counters, and categorized events. Simulation Analytics separates current and reset-archived runs, shows robot metrics and ranking, and exports the stored records as CSV.

Analytics and comparison endpoints:
- `GET /api/v1/analytics` — current runs, reset-archived runs, and recorded comparisons
- `POST /api/v1/analytics/pathfinding/compare` — runs BFS, DFS, and A* using one warehouse, start cell, and goal cell
- `GET /api/v1/analytics/export.csv` — downloads run, robot, timeline, and comparison rows
- `POST /api/v1/optimization/compare` — runs GA and PSO on the same allocation request and records both results

Metric definitions: simulation time is ticks × configured step interval; distance is actual robot cell moves; fleet utilization is busy robot ticks divided by online robot ticks; completion rate is completed tasks divided by all tasks in the run; waiting time sums robot wait ticks; average efficiency is deliveries per 100 busy robot ticks. Task completion time is measured from assignment recorded by the current run through delivery. Tasks already assigned before a run began do not have a complete timing sample, so they are omitted from the average. Ranking is ordered by deliveries (high to low), then blocked attempts, waiting, distance, and robot ID. Failed-task counts include only tasks explicitly marked `Failed`.

Analytics use in-memory storage: at most 20 current simulation sessions, 100 reset-archived runs, 200 records per comparison family, and the latest 1,000 categorized events per run are retained. Restarting the backend clears them. Pathfinding timing is one backend measurement per algorithm and can vary between runs; memory usage is not reported because the application does not collect it.

Backend checks, including Phase 07 KPI, comparison, event, archive, empty-state, and CSV coverage, can be run from `backend/` with:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

---

## Project Structure

```text
Swarmware AI/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/       # UI components (BackendStatusCard)
│   │   ├── hooks/            # React hooks (useHealthCheck)
│   │   ├── pages/            # Dashboard, simulation, and analytics views
│   │   ├── services/         # Typed HTTP API client (api.ts)
│   │   ├── simulation/       # Canvas editor, pathfinding, allocation, and movement
│   │   ├── types/            # Shared TypeScript interfaces
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── algorithms/       # A*, GA, PSO, and shared allocation costs
│   │   ├── api/              # FastAPI router & route handlers
│   │   │   └── routes/
│   │   │       ├── analytics.py
│   │   │       ├── health.py
│   │   │       ├── optimization.py
│   │   │       ├── pathfinding.py
│   │   │       └── simulation.py
│   │   ├── core/             # Environment-driven configuration
│   │   ├── models/           # Pydantic schemas
│   │   ├── analytics_service.py
│   │   ├── analytics_store.py
│   │   ├── analytics_export.py
│   │   └── simulation/       # Session state, task lifecycle, movement, and collision manager
│   ├── .env.example
│   ├── main.py
│   └── requirements.txt
├── docs/
│   └── screenshots/
│       ├── overview-dashboard.png
│       ├── ai-algorithms.png
│       └── warehouse-simulation.png
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** 20+ and **npm** 10+
- **Python** 3.11+ and **pip**

---

## Backend Setup & Run (FastAPI)

The backend runs independently from `backend/`.

### 1. Create and activate a virtual environment

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment variables (optional)

Copy `backend/.env.example` to `backend/.env` and adjust values if needed:

```bash
cp .env.example .env
```

Default configuration works out of the box for local development (`PORT=8000`, `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`).

### 4. Start the backend server

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Or run directly:
```bash
python main.py
```

### 5. Verify health endpoints

- `GET http://localhost:8000/health` — basic service check
- `GET http://localhost:8000/api/v1/health` — full API health response with timestamp and environment metadata
- `POST http://localhost:8000/api/v1/pathfinding/find` — run BFS, DFS, or A* against a supplied grid
- `POST http://localhost:8000/api/v1/optimization/ga` — generate a GA task-allocation recommendation
- `POST http://localhost:8000/api/v1/optimization/pso` — generate a discrete PSO task-allocation recommendation
- `POST http://localhost:8000/api/v1/optimization/compare` — run both optimizers and explain the measured winner
- `POST http://localhost:8000/api/v1/simulation/start` — start a synchronized simulation session
- `POST http://localhost:8000/api/v1/simulation/pause` — pause one session
- `POST http://localhost:8000/api/v1/simulation/resume` — resume one session
- `POST http://localhost:8000/api/v1/simulation/step` — execute one coordinated tick
- `POST http://localhost:8000/api/v1/simulation/reset` — restore a session's starting snapshot
- `GET http://localhost:8000/api/v1/simulation/state?simulation_id=...` — read a session state
- `http://localhost:8000/docs` — interactive Swagger / OpenAPI documentation

---

## Frontend Setup & Run (React + Vite + TypeScript)

The frontend runs independently from `frontend/`.

### 1. Install dependencies

```bash
cd frontend
npm install
```

### 2. Configure environment variables (optional)

Copy `frontend/.env.example` to `frontend/.env` if you need a custom backend URL:

```bash
cp .env.example .env
```

Defaults:
- `VITE_API_BASE_URL=http://localhost:8000`
- `VITE_API_PREFIX=/api/v1`

### 3. Start the development server

```bash
npm run dev
```

The frontend runs at `http://localhost:5173`.

### 4. Production build & lint

```bash
npm run build
npm run lint
```

---

## Independent Operation

- **Frontend alone:** Starts cleanly on port `5173` and gracefully displays an unreachable-backend state with retry controls if FastAPI is offline.
- **Backend alone:** Starts cleanly on port `8000` and serves `/health`, `/api/v1/health`, and OpenAPI docs independently.

---

## Architecture

```mermaid
flowchart LR
    Operator[Warehouse operator]
    UI[React + TypeScript UI\nEditor · fleet · tasks · analytics]
    Client[Typed API client]
    API[FastAPI + CORS\nPydantic request validation]
    Search[BFS · DFS · A*]
    Alloc[GA · discrete PSO]
    Sim[Simulation coordinator\nassignment · movement · collision checks]
    Store[In-memory run and comparison store]

    Operator --> UI
    UI --> Client
    Client <-->|JSON / CSV over HTTP| API
    API --> Search
    API --> Alloc
    API --> Sim
    Sim --> Search
    Sim --> Alloc
    Sim --> Store
    API --> Store
    Store --> API
```

The browser owns the editable warehouse and task setup. The API validates submitted snapshots and performs searches, allocation recommendations, coordinated simulation ticks, and analytics calculations. Run and comparison history is held in backend memory, so restarting the API clears it.

## Project Demonstration Guide

### Start both services on Windows

Open **two PowerShell terminals** in the project folder. Keep each server running in its own terminal.

**Terminal 1 — backend:**

```powershell
Set-Location -LiteralPath "D:\my_programe\AI\Swarmware AI\backend"
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation for this terminal, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned` and activate again. Keep this window open; the API is at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

**Terminal 2 — frontend:**

```powershell
Set-Location -LiteralPath "D:\my_programe\AI\Swarmware AI\frontend"
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). If Vite reports that port `5173` is already in use, check the other terminal: a Vite server for this project may already be running. Reuse that server or stop it with **Ctrl+C** in its terminal before starting another. To stop either service, focus its terminal and press **Ctrl+C**.

From the project root, use `Set-Location frontend` or the full quoted path above. `Set-Location ..\frontend` goes to the parent folder and will fail from the project root.

### Demo workflow

1. **Overview:** Confirm the API badge says Online and review the sample fleet and task counts.
2. **Warehouse Simulation:** Open the editor. Add shelves or obstacles on empty cells, or add pickup/drop-off stations and robots. Inspect the selected cell and live grid statistics. The default warehouse already has shelves, obstacles, stations, and three robots.
3. **Pathfinding:** Choose a robot, a reachable station, and BFS, DFS, or A*. Start the search and use Start/Next Step to view exploration and the final route. Compare BFS, DFS, and A* against the same grid and endpoints. BFS and A* return shortest paths on this unweighted grid; DFS is for traversal comparison and does not promise a shortest route.
4. **Tasks and robots:** Add a task with existing pickup and drop-off stations. Review its status in Task Management and check the robot roster.
5. **Run the fleet:** In Simulation Control, choose a pathfinder and allocator (Nearest Robot, GA, or PSO), set a speed, and select Start Simulation. Watch movement, pickup/drop-off transitions, event messages, and collision holds. Step advances one tick; Pause/Resume controls a run; Reset Run restores the session's starting snapshot.
6. **Analytics:** After a run records activity, review completion, distance, waits, utilization, robot ranking, and coordination events. Use the allocation comparison to compare GA and PSO recommendations on identical inputs; the comparison does not change task assignments. Use Export CSV to download the recorded analytics.
7. **API explorer:** Visit `/docs` on the backend to inspect request and response schemas and try endpoints directly.

### Algorithms and measured results

- **BFS** explores in layers and finds a minimum-hop path on an unweighted grid.
- **DFS** explores one branch at a time and may return a longer route.
- **A*** orders work with Manhattan distance and returns an optimal path for this unweighted, four-neighbor grid.
- **GA and discrete PSO** recommend one pending task per available robot. Both use the same A*-derived route distances, priority-adjusted route cost, workload-balance penalty, and penalty for leaving reachable work unassigned. They do not model dynamic congestion or queue waiting time. Their recommendation endpoint does not mutate the simulation.
- **Collision coordination** reserves destinations each tick and rejects duplicate destinations and pairwise position swaps. A blocked robot may yield; unresolved blockage can stall a run.
- **Analytics** are measured from recorded ticks and events. Pathfinding times are single-run measurements and vary with machine load. No memory-use metric is collected.

### Verification commands

Run backend unit and integration-style service tests from `backend/` after activating its virtual environment:

```powershell
python -m unittest discover -s tests -v
```

With the backend running, exercise its HTTP endpoints, input validation, simulation lifecycle, CORS preflight, analytics, and CSV download using the standard-library smoke script:

```powershell
python scripts/smoke_api.py
```

Run frontend checks from `frontend/`:

```powershell
npm run lint
npm run build
npm audit
```

The current frontend project does not include an automated browser test suite. The workflow above is the manual end-to-end demonstration path; use the API smoke script and frontend checks for repeatable local verification.

### Security, dependencies, and known limits

- The backend defaults to binding `127.0.0.1`; the example CORS allowlist contains only the two local Vite origins. Change both deliberately when exposing a deployment beyond the local machine.
- `.env` files are ignored by Git; `.env.example` files contain local development values and no credentials. Keep actual secrets out of source control.
- Backend direct dependencies are pinned in `backend/requirements.txt`; npm dependency resolution is captured by `frontend/package-lock.json`. Run `npm audit` when installing or updating packages to check current advisory data.
- Warehouse editing is browser-local; simulation sessions, analytics, and comparison records live in backend memory and are lost on API restart. This is a development prototype, not durable multi-user storage.
- Frontend lint/build and backend tests do not replace a formal browser automation suite, multi-browser compatibility matrix, production security review, or large-fleet load test.

## Phase 08 Validation Status

Validation completed **2026-12-16**:

- **PASS — backend unit suite:** 44 tests passed across pathfinding, GA/PSO allocation, collision coordination, task lifecycle, and analytics.
- **PASS — HTTP smoke checks:** 19 requests covered both health routes, pathfinding success/validation/unreachable results, GA, PSO, optimizer comparison, pathfinding comparison, every simulation lifecycle route, CORS preflight, analytics, and CSV response headers/content.
- **PASS — frontend lint and production build:** `npm run lint` and `npm run build` completed successfully; `npm ls --depth=0` reported the installed direct dependencies without invalid or unmet entries, and `package-lock.json` is present.
- **PASS — browser workflow:** editor placement, pathfinding visualization and BFS/DFS/A* comparison, task creation, robot/task pages, GA-driven simulation, pause/step/resume, completion, analytics comparison, and CSV download were exercised. The observed sample run delivered 7/7 tasks in 112 ticks, with 275 cell moves and 4 collision holds. The layout had no horizontal overflow at a 788 CSS-pixel viewport.
- **PASS — local dependency/configuration checks:** `pip check` reported no broken requirements; no local `.env` files or matching private-key/common-token patterns were found. Backend direct dependencies are pinned and npm has a lockfile. The API now defaults to `127.0.0.1` for local development.
- **NOT TESTED — live npm advisory audit:** `npm audit` could not obtain a response from `registry.npmjs.org`; no current vulnerability status is claimed.
- **NOT TESTED — large-fleet load/performance benchmark, formal penetration test, and cross-browser matrix.** The project also has no automated browser test suite; the browser workflow above was manual.
