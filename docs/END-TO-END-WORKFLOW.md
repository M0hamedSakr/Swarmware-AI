# SwarmWare AI — End-to-End Workflow Guide

**Think Together. Move Smarter.**

This guide describes the current SwarmWare AI application as implemented in the frontend and FastAPI backend. It is an operating manual for a local development prototype. It distinguishes measured behavior from recommendations and calls out controls or persistence features that the application does not provide.

## Contents

- [1. Launching the application](#workflow-launch)
- [2. Preparing the warehouse](#workflow-warehouse)
- [3. Managing robots](#workflow-robots)
- [4. Creating delivery tasks](#workflow-tasks)
- [5. Using BFS, DFS, and A*](#workflow-pathfinding)
- [6. Using GA and PSO task allocation](#workflow-allocation)
- [7. Running the multi-robot simulation](#workflow-simulation)
- [8. Reviewing analytics and exporting results](#workflow-analytics)
- [9. Completing and resetting a scenario](#workflow-reset)
- [10. Complete demonstration scenario](#workflow-demo)
- [11. Troubleshooting](#workflow-troubleshooting)
- [12. Current limits and implementation notes](#workflow-limits)
- [13. API and source reference](#workflow-reference)

## How the application fits together

The user edits a warehouse and task queue in the browser. Pathfinding, optimization requests, simulation ticks, and analytics are processed by FastAPI. The application has no database: warehouse and task setup is held in frontend memory; sessions and analytics are held in backend memory.

~~~mermaid
flowchart TD
    Start[Launch backend and frontend] --> Health[Check API connection]
    Health --> Warehouse[Prepare warehouse grid]
    Warehouse --> Robots[Place or verify robots]
    Robots --> Tasks[Create pending delivery tasks]
    Tasks --> Search[Inspect BFS, DFS, or A* routes]
    Search --> Compare[Optionally compare GA and PSO recommendations]
    Compare --> Configure[Choose pathfinder and allocator for simulation]
    Configure --> Run[Start, step, pause, and resume robot fleet]
    Run --> Events[Observe pickup, delivery, waiting, and coordination events]
    Events --> Analytics[Review run metrics and comparisons]
    Analytics --> Export[Download CSV]
    Export --> Reset[Reset the run or prepare another scenario]
~~~

### How algorithms work together

~~~mermaid
flowchart TD
    Inputs[Warehouse, robots, and tasks] --> Search[Pathfinding: BFS, DFS, or A*]
    Search --> Trace[Route result and search visualization]
    Inputs --> Optimizer[Analytics optimizer: GA or PSO]
    Optimizer --> Advice[Assignment recommendation and comparison]
    Advice -. does not change live tasks .-> Inputs
    Inputs --> Start[Start simulation with selected settings]
    Start --> Dispatch[Dispatch: Nearest Robot, GA, or PSO]
    Dispatch --> Route[Route each assigned robot with selected pathfinder]
    Route --> Coordination[Coordinate next-cell reservations and conflicts]
    Coordination --> State[Update robots, tasks, and event log]
    State --> Metrics[Analytics and CSV export]
~~~

The standalone optimizer uses A* route estimates even if the simulation will use BFS or DFS. Its recommendations remain separate from actual dispatch. In simulation, the selected allocator assigns work and the selected pathfinder plans robot routes.

---

<a id="workflow-launch"></a>
## 1. Launching the application

### Required software

The project README lists:

- Node.js 20 or newer and npm 10 or newer.
- Python 3.11 or newer and pip.

### Start the backend

Open a PowerShell terminal. Run backend commands from the backend directory:

~~~powershell
Set-Location -LiteralPath "D:\my_programe\AI\Swarmware AI\backend"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
uvicorn main:app --reload --host 127.0.0.1 --port 8000
~~~

If the virtual environment already exists, skip the virtual-environment creation command. If PowerShell blocks activation in this terminal, run the following command in that same terminal, then activate again:

~~~powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\.venv\Scripts\Activate.ps1
~~~

Wait for Uvicorn to report that the application startup is complete. Keep this terminal open. The project also supports starting from the backend directory with **python main.py**; its development configuration enables reload.

The backend environment file is optional. The checked-in example uses local development settings: host 127.0.0.1, port 8000, API prefix /api/v1, and local Vite CORS origins. If you change backend settings, restart the backend.

### Start the frontend

Open a second PowerShell terminal. Keep the backend terminal running.

~~~powershell
Set-Location -LiteralPath "D:\my_programe\AI\Swarmware AI\frontend"
npm install
npm run dev
~~~

Use the URL printed by Vite. The default local URL is [http://127.0.0.1:5173](http://127.0.0.1:5173). Keep this terminal open too. If Vite says another development server for this project already owns port 5173, reuse that server or stop the existing server with Ctrl+C in its own terminal before starting another. Do not start a second frontend process in the same project.

To stop either service, focus its own terminal and press Ctrl+C.

> **Screenshot placeholder 1 — Running application and main navigation.** Add an application screenshot here showing the Overview page, the navigation, and the API status badge. The repository contains no application screenshots; its hero illustration is not a UI capture.

### Verify the backend connection

The UI starts on **Overview**. The API status badge in the top bar should say **API Online** when the health check succeeds.

The Settings page provides a fuller check:

1. Open **Settings** from the sidebar.
2. Review the **FastAPI Health Check** card and its target endpoint.
3. Select **Re-check** if the card is offline or still checking.
4. Confirm the service and status fields show the expected response.

The backend health URLs are:

| URL | Purpose |
|---|---|
| [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) | Basic service health |
| [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health) | Versioned API health, including environment and timestamp |
| [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) | Interactive OpenAPI / Swagger reference |
| [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc) | ReDoc API reference |

The Settings page also displays the frontend API base URL and prefix, the one-active-task-per-robot rule, and the configured simulation engine. The defaults are documented in [backend/.env.example](../backend/.env.example) and [frontend/.env.example](../frontend/.env.example).

### Understand the main dashboard

The **Overview** page combines:

- Operational cards for total, available, and busy robots, pending tasks, and completed tasks.
- A read-only warehouse preview with cell inspection and an **Open Editor** button.
- A robot roster.
- The current task queue, with **Add Task** and per-task **Edit** actions.
- An overview of the five listed pathfinding and optimization algorithms.

The dashboard sample starts with a generated 12-row by 18-column warehouse, three robots, and six pending tasks. Values in this initial view come from frontend sample state; they are not live warehouse hardware telemetry.

### Navigate between sections

Use the sidebar. On a narrow screen, open it with the menu button.

| Section | What it is for |
|---|---|
| **Overview** | Summary cards, preview, robot roster, task queue, and algorithm overview |
| **Warehouse Simulation** | Full grid editor, pathfinding controls, and live simulation controls |
| **Robots** | Read-only robot status, position, current task, and battery display |
| **Tasks** | Delivery queue and task editing |
| **AI Algorithms** | Descriptions and implementation labels for BFS, DFS, A*, GA, and PSO |
| **Analytics** | Run KPIs, comparison tools, performance views, history, and CSV export |
| **Settings** | Backend health check and displayed API configuration |

The Settings page does not provide a general preferences form. The Robots page does not provide controls to edit robot status or battery.

---

<a id="workflow-warehouse"></a>
## 2. Preparing the warehouse

### Open and read the editor

From **Overview**, select **Open Editor**. The sidebar's **Warehouse Simulation** item opens the same page.

The default generated grid is 12 rows by 18 columns. Coordinates are zero-based: the top-left cell is row 0, column 0. A cell contains one element at a time. Shelves and obstacles block robot travel; pickup and drop-off stations and robots occupy walkable cells.

The right-side **Warehouse Information** panel recalculates dimensions, total cells, walkable and blocked cells, element counts, and details for the selected cell. Select a cell to inspect its row, column, cell type, walkability, station ID/type, or robot information.

### Set the dimensions

The grid-size form has **Rows**, **Cols**, and **Apply Size**.

- Rows are constrained to 6–30.
- Columns are constrained to 8–36.
- Applying a size keeps cells and objects that remain within the new bounds. Objects outside the resized area are removed.
- Resizing does not automatically repair task references to stations that were removed. Review and edit any affected tasks before starting a simulation.

A grid is not saved to a project file or database. The current layout is held in frontend memory.

### Use the editor toolbar

Choose a toolbar tool, then click a cell on the canvas. Tool actions are validated when a cell is clicked.

| Tool | Effect and placement rule |
|---|---|
| **Select** | Inspect cells. Drag to pan the canvas; Shift+drag, middle mouse, or Space+drag can also pan. |
| **Add Shelf** | Place one non-walkable shelf cell. The destination must be empty. |
| **Add Obstacle** | Place one non-walkable obstacle cell. The destination must be empty. |
| **Add Pickup** | Place a pickup station on an empty walkable cell. The app assigns the next P-## ID. |
| **Add Drop-off** | Place a drop-off station on an empty walkable cell. The app assigns the next D-## ID. |
| **Add Robot** | Place a robot on an empty walkable cell. The app assigns the next R-## ID, gives it 100% displayed battery, and marks it Available. |
| **Erase** | Clear the selected cell. If it contains a station or robot, that entity is removed from the warehouse data as well as the canvas. |

The generated ID advances from the highest matching existing numeric ID, so removing an earlier station or robot does not necessarily reuse that lower number.

The canvas includes **Zoom in**, **Zoom out**, and **Reset zoom** controls. Ctrl+wheel or Meta+wheel zooms around the pointer. Hover to see a cell summary. The legend distinguishes shelves, obstacles, pickup/drop-off stations, and available/busy robots.

> **Screenshot placeholder 2 — Warehouse editor.** Add an application screenshot here showing the size controls, editor toolbar, canvas, legend, and warehouse inspector.

### Handle validation feedback

A cell cannot hold multiple objects. Shelves and obstacles cannot replace any occupied cell; robots and stations cannot be placed on blocked or occupied cells. If a placement is rejected, the app displays an **Invalid Placement** message. Select an empty cell of the required type and retry.

When a simulation is running, warehouse edits and resize/reset/clear actions are blocked with a **Pause Before Editing** message. Reset the run before making a new layout when you need to preserve a clean starting snapshot.

### Generate, reset, or clear the layout

These controls have different effects:

- **Generate Default Warehouse** replaces the current elements with a generated layout at the current dimensions.
- **Reset Warehouse** asks for confirmation, then restores the standard 12×18 sample layout.
- **Clear Warehouse** asks for confirmation, then removes all shelves, obstacles, stations, and robots while retaining the current dimensions.

Generating or resetting the warehouse also drops the frontend's current simulation-session reference and returns Assigned or In Progress tasks to Pending. It does not reset Completed tasks. Clearing leaves no robots or stations, so create them before starting work. There is no Save control; reloading the browser restores the frontend's initial sample warehouse and tasks.

---

<a id="workflow-robots"></a>
## 3. Managing robots

### Create a robot

There is no Add Robot form on the Robots page. Create one in **Warehouse Simulation**:

1. Select **Add Robot** in the editor toolbar.
2. Click an empty, walkable cell.
3. Read the success notice for its assigned ID and starting coordinate.
4. Inspect it in the canvas inspector or open **Robots** from the sidebar.

The new robot's starting position is the clicked cell. IDs use R-01, R-02, and so on, based on the highest existing robot ID. New robots start as **Available**, with 100% battery displayed and no current task.

### Read the fleet roster

The **Robots** page is a read-only roster. Each card shows the robot ID, status, availability description, current task (or None), row/column, a derived inbound/outbound row label, and a battery gauge. The Overview page also shows a compact roster.

| Displayed status | Meaning in the UI |
|---|---|
| **Available** | Ready for assignment |
| **Busy** | Has one current task |
| **Charging** | At a charging bay, as represented by the input robot state |
| **Offline** | Not eligible for allocation |

The editor currently creates Available robots and offers no control for changing a robot to Charging or Offline. The battery is displayed but the current UI does not provide charging controls or a battery-consumption workflow. During simulation, the backend execution phase can also show Assigned, MovingToPickup, PickingUp, MovingToDropoff, Delivering, Waiting, Blocked, or Offline in canvas hover details; these phases are not all separate fleet-status controls.

A robot can have at most one active task. A busy robot becomes available when it completes delivery; the dispatcher can give it another pending task on a later simulation tick. To remove a robot, use **Erase** on its cell. There is no direct robot rename, relocate, or status-edit form.

### Robot execution-state flow

~~~mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Assigned: dispatcher selects task
    Assigned --> MovingToPickup: movement planning begins
    MovingToPickup --> PickingUp: pickup reached
    PickingUp --> MovingToDropoff: task becomes In Progress
    MovingToDropoff --> Delivering: drop-off reached
    Delivering --> Available: delivery completes and task is cleared
    MovingToPickup --> Waiting: next cell is unavailable
    MovingToDropoff --> Waiting: next cell is unavailable
    Waiting --> MovingToPickup: retry resumes pickup route
    Waiting --> MovingToDropoff: retry resumes delivery route
    MovingToPickup --> Blocked: station missing or no route
    MovingToDropoff --> Blocked: station missing or no route
    Blocked --> MovingToPickup: route becomes available
    Blocked --> MovingToDropoff: route becomes available
    [*] --> Offline: input robot is offline
~~~

**Waiting** and **Blocked** preserve the movement phase to resume. **Offline** is an input state; the editor does not provide a control to switch a robot online or offline.

---

<a id="workflow-tasks"></a>
## 4. Creating delivery tasks

### Open the task form

The **Add Task** button is available on Overview and Tasks. It is also available in Simulation Control when the simulation is not running.

1. Select **Add Task**.
2. Choose a **Pickup Location** from the current warehouse's pickup stations.
3. Choose a different **Drop-off Location**.
4. Select a **Priority**: Low, Medium, High, or Critical.
5. Select **Create Task**.

The form starts with the first available pickup and drop-off choices and Medium priority. It rejects missing or unknown station IDs, identical pickup/drop-off IDs, and invalid priorities. If there is no pickup or drop-off station, add one in the warehouse editor first. New tasks receive the next TSK-### ID, start as Pending, and have no assigned robot until simulation dispatches them.

### Edit and review tasks

The Task Management table shows task ID, pickup, drop-off, priority, status, assigned robot, and an **Edit** button. Editing changes pickup, drop-off, and priority; it does not provide a delete button or a status selector. The task list is shared between Overview, Tasks, and Warehouse Simulation.

| Task status | Meaning |
|---|---|
| **Pending** | Waiting for a dispatcher and an eligible robot |
| **Assigned** | Paired with a robot and travelling to pickup |
| **In Progress** | Pickup has been recorded; robot is carrying the task to drop-off |
| **Completed** | Delivery was recorded |
| **Failed** | A supported status value shown if supplied in task state; the current UI has no manual fail action |

~~~mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Assigned: simulation dispatcher assigns eligible robot
    Assigned --> InProgress: assigned robot reaches pickup
    InProgress --> Completed: robot reaches drop-off
    Completed --> [*]
~~~

This shows the normal task lifecycle. **Failed** is a schema-supported status, but the UI has no action that transitions a task to Failed.

During a run, the allocation algorithm assigns only Pending tasks to Available robots with no active task. Busy or Offline robots are not candidates. With fewer available robots than pending tasks, some work remains pending for a later dispatch cycle. Each task must reference a pickup and drop-off ID that exists in the warehouse when the API starts a simulation.

If you erase or resize away a station that a task references, edit that task to use valid current stations before starting. The frontend does not delete or repair that task automatically.

> **Screenshot placeholder 3 — Task creation and queue.** Add an application screenshot here showing the Add Delivery Task form and the task table with priority and status columns.

---

<a id="workflow-pathfinding"></a>
## 5. Using BFS, DFS, and A*

### What the algorithms do

The editor's **Pathfinding & Search Visualization** panel sends the current grid's blocked cells, a selected robot's current location, and a destination to the backend.

| Algorithm | Behavior in this application |
|---|---|
| **BFS** | Breadth-first exploration; returns a minimum-move route on this unweighted, four-neighbor grid. |
| **DFS** | Depth-first exploration; returns a valid route when one is found, but does not promise a shortest route. |
| **A*** | Uses Manhattan distance to guide a heap-based search. On this uniform-cost, four-neighbor grid, it returns an optimal route. It is not guaranteed to be faster than BFS on every input. |

The standalone search treats SHELF and OBSTACLE cells as blocked. Dynamic robot conflicts are handled separately by simulation coordination.

### Run and visualize one search

1. Open **Warehouse Simulation** and make sure at least one robot exists.
2. In **Robot start**, choose the robot. The start coordinate is that robot's current row and column.
3. In **Destination**, choose a listed P-## or D-## station.
4. To select a grid cell instead, choose **Choose goal on map**, then click the target cell. The backend validates blocked or out-of-range goals.
5. In **Search algorithm**, choose A* Search, Breadth-First Search, or Depth-First Search.
6. Select **Start Search**. The API computes the route and the animation begins when a trace is returned.
7. Use **Pause**, **Resume** (the button reads **Start** before the first playback event), **Next Step**, and **Reset** to control the visualization.
8. Change **Animation speed** to Fast, Normal, or Slow. This controls trace playback, not robot simulation speed.

The path panel also has a **Compare BFS, DFS, A*** button. It runs all three searches against the same current grid, robot start, and goal and presents a comparison table. This panel comparison is a live view; it does not itself create a saved Analytics comparison record.

### Interpret the search trace and metrics

- **Visited** cells are discovered and added to the search frontier.
- **Expanded** cells are removed from the frontier and have their neighbors examined. A visited cell is not necessarily expanded before a search ends.
- **Final path** is the returned route from start to goal. Path length counts grid moves and excludes the starting cell.
- **Start**, **Goal**, and **Blocked** use separate legend colors.

The result card reports **Path found**, **Path length**, **Visited / Expanded** counts, and a single backend **Execution time** measurement. The playback header counts displayed search events; it is different from route length.

If a walkable target cannot be reached, the backend returns a no-path result and the UI shows a **No path found** warning. A blocked or out-of-bounds start/goal is rejected as an API validation error and shown as a Pathfinding Error instead.

> **Screenshot placeholder 4 — Pathfinding panel.** Add a real application capture here showing the robot and goal selectors, algorithm selector, animation controls, map legend, and result metrics.

---

<a id="workflow-allocation"></a>
## 6. Using GA and PSO task allocation

### Open the optimizer

Open **Analytics** and scroll to **AI task allocation optimizer**. It shows the number of Pending tasks and Available robots in the current warehouse. Optimization is useful when valid station references, pending tasks, and available robots exist.

The optimizer's **Algorithm** selector chooses Genetic Algorithm (GA) or Particle Swarm Optimization (PSO). The numeric inputs and defaults are:

| Input | Default | Accepted range |
|---|---:|---:|
| Population | 36 | 4–120 |
| GA generations | 60 | 1–300 |
| PSO iterations | 60 | 1–300 |
| Mutation rate | 0.12 | 0–1 |
| Inertia | 0.72 | 0–1.5 |
| Cognitive weight | 1.49 | 0–3 |
| Social weight | 1.49 | 0–3 |
| Random seed | Blank / unspecified | 0–4,294,967,295 |

An optional seed makes a run's random input explicit. The frontend and API validate ranges; an invalid request appears as an optimizer error.

### Run GA or PSO

1. Choose **Genetic Algorithm (GA)** or **Particle Swarm Optimization (PSO)**.
2. Set parameters for the selected comparison, or keep the defaults.
3. Optionally enter a random seed.
4. Select **Run selected algorithm**.
5. Review the assignment table, fitness, route distance, workload variation, A* preprocessing time, execution time, fitness history, and per-robot workload.

A recommendation considers Pending tasks and Available robots without a current task. It assigns at most one task per robot per optimizer result. It computes route distance with A* from each eligible robot to pickup and then from pickup to drop-off. The task priority adjusts route cost; workload balance and a penalty for leaving reachable work unassigned also affect fitness. Neither optimizer models live congestion or queue waiting time.

### Compare GA and PSO fairly

1. Keep the same warehouse, task list, and parameter values.
2. Select **Compare GA and PSO**.
3. Read the winner/tie explanation and the two result panels.

The comparison endpoint sends both algorithms the same allocation input and records the comparison for Analytics. It creates a recommendation only; it does not change task statuses, reserve robots, or move the fleet. The recorded comparison is not an assignment review or an Apply button.

| Result | How to interpret it |
|---|---|
| **Best fitness** | Optimizer objective score; lower is better when comparing solutions with the same number of assigned tasks. The comparison first prefers the result that assigns more pending tasks, then compares fitness and tie-break metrics. |
| **Total estimated distance / Route distance** | Sum of estimated A* grid moves for recommended robot-to-pickup and pickup-to-drop-off legs. It is not distance already traveled. |
| **Execution time** | Time spent in the selected optimizer; A* path preprocessing is reported separately. It is a single measurement and varies with machine load. |
| **Generations / iterations** | Configurable input values. The API response includes optimizer step counts, but the current result cards do not display those counts as a separate metric. The fitness sample count is displayed instead. |
| **Successfully assigned tasks** | Recommended tasks out of the Pending tasks in this input. Unassigned and unreachable IDs are listed when present. |
| **Workload distribution** | Per-robot task count and estimated route distance. A lower workload standard deviation indicates a more even estimated distance load. |

GA and discrete PSO search allocation candidates. BFS, DFS, and A* search grid routes. In the optimizer, A* supplies distance estimates regardless of the pathfinder later chosen for live simulation.

To apply work in the actual simulation, choose GA or PSO under **Task Allocation** in **Warehouse Simulation** and start/step the simulation. The backend dispatcher then assigns eligible tasks. There is no optimizer recommendation application button.

> **Screenshot placeholder 5 — GA/PSO optimizer.** Add a real application capture here showing parameter inputs, the comparison result, fitness convergence, and workload bars.

---

<a id="workflow-simulation"></a>
## 7. Running the multi-robot simulation

### Prepare and configure

Before dispatch:

1. Confirm shelves, obstacles, stations, and robots form the intended map.
2. Confirm every task points to a current pickup and drop-off station.
3. Confirm at least one robot is Available. Robots begin with at most one active task each.
4. In **Simulation Control**, select a pathfinding algorithm: A*, BFS, or DFS.
5. Select a task allocator: Nearest Robot, GA, or PSO.
6. Select Fast, Normal, or Slow speed before starting if you want its value reflected in reported simulation time.

Defaults are A* pathfinding, GA allocation, and Normal speed. The speed choices are Fast 250 ms, Normal 520 ms, and Slow 1100 ms per UI tick.

### Start, watch, and control the run

Select **Start Simulation**. The browser sends the current warehouse and task snapshot to FastAPI. The UI then requests synchronized simulation steps at the selected interval. The first tick dispatches eligible Pending tasks. Assignment events and task/robot status changes appear in the queue, canvas, counters, and event log.

| Control | Effect |
|---|---|
| **Start Simulation** | Creates a backend session and begins periodic steps. |
| **Pause** | Stops the UI's automatic step loop and pauses the backend session. |
| **Resume Simulation** | Continues an existing non-completed session. |
| **Step** | Advances exactly one backend tick. If no session exists, it initializes one from the current setup and advances one tick. |
| **Reset Run** | Restores the session's warehouse and task snapshot captured at its start and returns the session to a paused, tick-zero run. A run with activity is archived in Analytics. |
| **Simulation speed** | Sets the UI step interval. Choose it before starting for accurate time analytics; changing it during a run changes the browser step cadence, while the backend's elapsed-time calculation retains the speed recorded at session start. |

The status badge can show READY, RUNNING, PAUSED, STALLED, or COMPLETED. A completed run cannot resume; use **Reset Run** to start again from its captured snapshot.

### Follow pickup and delivery

The backend changes a dispatched Pending task to Assigned and marks its robot Busy. The robot follows a route to pickup. On arrival the pickup event is recorded and the task becomes In Progress; the robot is carrying it. It then follows a route to the task's drop-off. Delivery changes the task to Completed, clears the robot's current task, and makes the robot Available. Pending tasks can be dispatched to that robot on later ticks.

The queue counters show queued, active, and delivered tasks. The event log shows recent movements and task actions. The canvas displays planned paths, robot state, current positions, and any reserved cells returned for the tick. Hover a robot to inspect its state and carried task.

### Collision avoidance and waiting

The simulation plans movement one cell at a time. For each tick, the coordinator:

1. Collects robots' next-cell proposals and tracks occupied positions.
2. Resolves multiple robots that request the same destination using a deterministic, rotating priority order.
3. Reserves accepted destination cells and rejects conflicting movement cycles, including pairwise position swaps.
4. Holds a denied robot in place and records a waiting/blocked event. It may route a blocked active robot through a free staging cell after repeated blockage; an idle robot can also yield a free neighboring cell.

If two robots request the same cell, at most one receives that cell for the tick; the other waits and can try again on a later tick. If two robots request each other's occupied cells, the swap is rejected and they wait. The counters **Collision holds** and **Prevented collisions** report safely held conflicting moves, not physical impacts. The event log may show waiting, blocked, yielding, or route recalculation messages. A collision hold is not expected on every run.

The run can become **STALLED** if pending work cannot be dispatched or active robots remain blocked through retries. Review the map, stations, robot positions, and task reachability; then reset the run and adjust the setup before trying again.

While a run is actively RUNNING, editor actions are blocked. For edits between runs, reset the current run first when you need to preserve the original task snapshot and analytics archive. Changing the warehouse or task queue can drop the browser's current session reference; the old in-memory backend session may remain in Analytics.

> **Screenshot placeholder 6 — Live simulation.** Add a real application capture here showing robot movement, task statuses, simulation controls, counters, and the event log.

---

<a id="workflow-analytics"></a>
## 8. Reviewing analytics and exporting results

Open **Analytics** after at least one simulation step. The page refreshes its backend data periodically. With no matching recorded run, measured values show dashes and the timeline, robot performance, and event sections show explanatory empty states.

Analytics associates a run with a scenario ID derived from the warehouse and task input. If the current warehouse or task list changes, the Analytics page may show **NO RUN** for that new scenario even though an older run remains in the current/historical run table.

### KPIs

| KPI | Meaning |
|---|---|
| **Total robots** | Robot count in the selected run, or current input if there is no matching run |
| **Available robots / Busy robots** | Current run or input status counts; one active task per busy robot |
| **Completed tasks** | Tasks whose state is Completed |
| **Pending tasks** | Pending count; the card detail also reports Assigned and In Progress work as active |
| **Failed tasks** | Explicit Failed state only; the current UI does not manually mark a task failed |
| **Distance traveled** | Successful robot cell moves, in grid cells |
| **Avg task time** | Mean time from assignment recorded in this run through delivery; tasks already assigned before timing began may be omitted |
| **Simulation time** | Tick count multiplied by the speed interval recorded when the session started |
| **Fleet utilization** | Busy robot ticks divided by online robot ticks |
| **Completion rate** | Completed tasks divided by tasks in the selected run. Without a matching run, the page derives it from the current task state. |
| **Prevented collisions** | Conflicting moves held by coordination |
| **Waiting time** | Accumulated robot wait ticks multiplied by the recorded speed interval |
| **Avg efficiency** | Deliveries per 100 busy robot ticks |

### Charts, ranking, and event details

- **Completed tasks over time** plots cumulative completed-task count across the run timeline. A chart requires at least one simulation tick.
- **Task distribution** displays Completed, Active, Pending, and Failed counts.
- **Robot performance and ranking** shows rank, deliveries, status, distance, average task time, waiting, blocked attempts, and utilization. Ranking is ordered by deliveries descending, then fewer blocked attempts, less waiting, shorter distance, and robot ID.
- **Robot distance traveled** and **Robot utilization** show per-robot bars for the selected run.
- **Measured waiting bottlenecks** compares recorded robot waiting time.
- **Average measured delivery time** includes complete assignment-to-delivery samples only.
- **Recent coordination events** lists the latest relevant wait, blocked, route-recalculation, and completion events.
- **Current and historical runs** lists scenario, run, status, ticks, tasks, distance, and start time.

### Compare pathfinders and allocators from Analytics

The **Pathfinding comparison** control in Analytics chooses a path pair from the current task and robot state, then records BFS, DFS, and A* on identical blocked cells, start, and goal. The UI displays path found, moves, visited, expanded, and one-run execution time. This is separate from the unsaved three-algorithm table in the Warehouse Simulation panel.

The **AI task allocation optimizer** can run GA or PSO recommendations and compare both. Recorded comparison cards show fitness, estimated distance, assignment counts, runtime, sample counts, and a GA/PSO fitness-convergence chart. The chart uses cyan for GA and orange for PSO; lower fitness is better for an equal number of assignments. This comparison does not change the live task queue.

### Export a CSV

Select **Export CSV** in the Analytics page. The browser downloads **swarmware-analytics.csv**. It contains rows for current and archived runs, fleet and robot metrics, timeline points, categorized events, pathfinding comparisons, and GA/PSO comparison results. It exports analytics already in backend memory; it does not create durable project storage.

Run and comparison data is volatile. The backend retains at most 20 current sessions, 100 archived runs, 200 records per comparison family, and the latest 1,000 categorized events per run. Restarting the backend clears this data.

> **Screenshot placeholder 7 — Analytics.** Add a real application capture here showing the KPI cards, timeline/task distribution, robot ranking, comparisons, run history, and Export CSV button.

---

<a id="workflow-reset"></a>
## 9. Completing and resetting a scenario

### Confirm completion

A normal completed scenario should show:

- Tasks in **Completed** status and a delivered count matching the tasks in the run.
- Robots back to **Available**, with no current task.
- Simulation status **COMPLETED**.
- Final ticks, cell distance, path searches, and any collision holds on the Simulation page.
- The matching run and measured KPIs in Analytics.

If the simulation is paused or stalled, those states are not completion. Check the status badge and task queue.

### Keep a result, then reset the run

1. Open Analytics and review the current run and recorded comparisons.
2. Select **Export CSV** if you need a file copy.
3. Return to **Warehouse Simulation** and choose **Reset Run**.
4. The backend archives a run with recorded ticks, restores the warehouse/tasks captured when that session began, generates a new run ID, and leaves the new run paused at tick 0.
5. Select **Resume Simulation** or **Step** to run the restored scenario again.

A run reset does not clear the current warehouse editor configuration or the initial task snapshot for that session.

### Reset or clear the warehouse configuration

Use the warehouse controls for a layout change:

- **Generate Default Warehouse** uses the current grid dimensions.
- **Reset Warehouse** restores the standard 12×18 sample layout.
- **Clear Warehouse** empties the current grid but keeps its dimensions.

These controls are not the same as **Reset Run**. They replace or clear the frontend grid and release the browser's simulation-session reference. Active Assigned/In Progress tasks are returned to Pending by these warehouse-wide controls, but Completed tasks remain Completed. There is no general task reset or task delete control. For a clean initial app state, reloading the browser restores the frontend's original sample data; it does not restart the backend or erase backend analytics.

Before reusing existing tasks on a changed layout, confirm their station IDs still exist. If a task refers to an erased or resized-away station, edit it to valid current stations before starting.

---

<a id="workflow-demo"></a>
## 10. Complete demonstration scenario

This walkthrough uses a compact 8-row by 12-column version of the generated sample layout. Its dimensions and seeded IDs/coordinates below follow the current layout generator. The six initial tasks are sample inputs. The walkthrough does not claim measured path lengths, runtimes, collision counts, or optimizer winners; those depend on the run and machine.

### Starting setup

In **Warehouse Simulation**, set **Rows** to 8 and **Cols** to 12, select **Apply Size**, then select **Generate Default Warehouse**. Generation keeps the current dimensions and creates shelves, obstacles, three robots, three pickup stations, and three drop-off stations. It restores station IDs P-01 through P-03 and D-01 through D-03, which match the initial task queue's references. You can optionally erase R-03 and place it again with **Add Robot** to practice adding a robot; when R-01 and R-02 remain, its next ID is R-03.

The default coordinates are zero-based:

| Object | Example default coordinate |
|---|---|
| R-01 | Row 1, column 2 |
| R-02 | Row 4, column 2 |
| R-03 | Row 6, column 9 |
| P-01, P-02, P-03 | Rows/columns (1,1), (4,0), (6,1) |
| D-01, D-02, D-03 | Rows/columns (1,10), (4,11), (6,10) |

The initial task queue contains TSK-101 through TSK-106 with different pickup/drop-off pairs and priorities. These are sample inputs, not recorded simulation results.

### Walk the scenario

1. **Inspect the layout.** In Warehouse Simulation, select cells to verify clear aisles and blocked shelf/obstacle cells. Add an obstacle or shelf only if the route you want to study still has a reachable detour.
2. **Verify the fleet.** Open Robots and confirm R-01 through R-03 are Available and have no current tasks.
3. **Review or add work.** Open Tasks. Keep the sample queue or use Add Task, for example P-01 to D-01 at High priority. The task should appear as Pending.
4. **Inspect a route.** In the pathfinding panel, choose R-01, select P-01, and run A*. Replay with Next Step or compare BFS, DFS, and A*. No specific route length is assumed here.
5. **Compare allocation proposals.** Open Analytics, select GA, and optionally set a seed. Run it and inspect the proposal. Select PSO and run it, or choose Compare GA and PSO for identical inputs. Do not expect the task queue to change from these recommendations.
6. **Run an actual allocation.** Return to Warehouse Simulation. Choose A* for movement and GA or PSO for task allocation. Select Normal speed before starting. Select Start Simulation. The first ticks show assignments in the task table and event log.
7. **Follow work through the fleet.** Watch Busy robots move to pickup, switch task state to In Progress after pickup, travel to drop-off, and become Available after delivery. Remaining Pending tasks can be assigned as robots become free.
8. **Observe coordination.** If two robots request a conflicting cell, inspect the event log and Collision holds. The application may not produce a conflict in a given run; a zero count means no move needed to be held during that run.
9. **Finish and measure.** Wait for COMPLETED, then review task statuses, robot availability, run KPIs, timeline, ranking, distance, waits, and events in Analytics. Export the CSV if needed.
10. **Prepare a second run.** Reset Run to archive and restore this session's starting snapshot. To try a different map, reset the run first, then edit the warehouse and confirm task station references.

This flow uses all three pathfinding choices, both allocation optimizers, the nearest-robot allocator option, and the synchronized simulation without treating an offline optimization recommendation as a live assignment.

---

<a id="workflow-troubleshooting"></a>
## 11. Troubleshooting

The first column below identifies the observed symptom. Follow verified steps first. Advice labeled **Possible check** is a diagnostic suggestion, not a guaranteed fix for every machine.

| Symptom | Steps |
|---|---|
| Backend does not start | **Verified:** run commands from the backend directory, activate its virtual environment, install backend/requirements.txt, and use the documented Uvicorn command. If PowerShell blocks activation, apply the Process-scope execution policy shown in Section 1. **Possible check:** inspect the terminal for a missing dependency or port 8000 already in use; verify the health URL before starting another server. |
| Frontend does not connect to backend | **Verified:** keep both terminals running, open Settings, and select Re-check. Confirm the displayed base URL and API prefix match the backend. The defaults are http://localhost:8000 and /api/v1; backend CORS defaults allow localhost and 127.0.0.1 on port 5173. **Possible check:** after changing frontend .env values, restart Vite so it loads the new environment. |
| Vite reports an existing process or port lock | **Verified:** reuse the currently running project server, or stop its terminal with Ctrl+C and retry. The application should be opened at the URL Vite prints. |
| Shelf/obstacle/station/robot placement is rejected | **Verified:** inspect the selected cell and choose an empty cell. Shelves/obstacles block movement; stations/robots require an empty walkable cell. Erase the current element first if replacing it. |
| No robot can take a task | **Verified:** add a robot on an empty walkable cell and confirm at least one robot is Available. Busy robots already have one task; the current editor cannot change a robot from Offline/Charging to Available. |
| No path is found | **Verified:** check that start and goal are in bounds and not blocked, then inspect shelves/obstacles for a connected detour. A walkable but disconnected target produces a No path found result. A blocked or out-of-bounds coordinate is an API validation error. |
| Optimizer lists an unassigned or unreachable task | **Verified:** ensure a robot is available and both station IDs still exist. GA/PSO assign only Pending work to eligible robots and report tasks they cannot recommend. They do not force a route through blocked cells. |
| Simulation is STALLED | **Verified:** inspect pending tasks, station validity, robot positions, and blocked corridors. Reset the run, remove or reposition a blocking element, or place an available robot where it can reach the remaining work; then start a fresh run. |
| Robot is WAITING or BLOCKED | **Verified:** waiting is the coordinator holding a conflicting next move. Read the event log and let later ticks retry or recalculate. A persistent block can stall the session; reset and revise the map if it does not clear. |
| Simulation does not appear to advance | **Verified:** check the status badge. A PAUSED run needs Resume Simulation; a COMPLETED run needs Reset Run before it can run again. Step advances one tick. **Possible check:** confirm the API badge is Online and read any Simulation Request Failed message. |
| Task cannot be submitted | **Verified:** choose existing, distinct pickup and drop-off stations and a listed priority. If a station was erased or resized away, edit the task to current station IDs. |
| Analytics shows NO RUN or dashes | **Verified:** run or step the simulation, then allow Analytics to refresh. Confirm the current warehouse/task scenario matches the run. A changed scenario does not automatically display metrics from a different input. Reset archives only runs with ticks; a backend restart clears volatile records. |
| Robot/task state after editing is confusing | **Verified:** reset the run before changing its warehouse or task setup when you need a clean snapshot. A paused session can lose its browser reference when the setup changes; the old backend record may still appear in Analytics. |

---

<a id="workflow-limits"></a>
## 12. Current limits and implementation notes

These are current product boundaries, not instructions for unavailable features:

- **No Save/Load warehouse control:** grid and task setup exist in frontend memory and return to initial sample state after a browser reload.
- **Volatile backend history:** simulation sessions, archived analytics, and comparison records are in memory and are removed when the backend restarts. No database is configured.
- **Robot page is informational:** create/remove robots through the grid editor. The UI has no status, battery, or robot-ID edit form. Battery is displayed but not managed by a charging workflow.
- **Task table has no delete or manual status transition:** tasks can be created and edited. Failed is a supported data status, but the UI has no manual fail action.
- **GA/PSO output is advisory:** the optimizer page returns recommendations and comparisons. Only the allocation choice in Simulation Control participates in actual dispatch.
- **Generation/iteration counts are not shown in optimizer result cards:** the fields can be configured and the API returns step counts, but the visible result card shows fitness sample count rather than a separate generations/iterations value.
- **Pathfinding comparisons are two different UI actions:** the Warehouse Simulation panel computes a live, non-recorded table; the Analytics panel records a comparison.
- **Analytics is scenario-aware:** if the current frontend input no longer matches the run's scenario ID, the KPI area can show NO RUN even though other runs remain in the history table.
- **Task timing can be absent:** average delivery time includes assignments and completions measured within a run. Pre-assigned work may not have a complete sample.
- **Failure handling is limited:** optimizer inputs can report unreachable work and simulation can become STALLED. There is no UI action to manually mark a task Failed.
- **Changing simulation speed after start:** the UI changes how often it requests ticks, but backend analytics use the speed value captured at session start. Set speed before starting when comparing simulation-time values.
- **No application screenshots are checked in:** the guide contains labeled screenshot placeholders. Add genuine captures later if desired; no stock images or fabricated captures are used here.

---

<a id="workflow-reference"></a>
## 13. API and source reference

### API operations used by the workflows

The interactive docs at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) expose request/response schemas. The main UI maps to these operations:

| Operation | Used for |
|---|---|
| GET /health and GET /api/v1/health | Backend status |
| POST /api/v1/pathfinding/find | One BFS, DFS, or A* search |
| POST /api/v1/optimization/ga | GA recommendation |
| POST /api/v1/optimization/pso | PSO recommendation |
| POST /api/v1/optimization/compare | Same-input GA/PSO comparison, recorded for Analytics |
| POST /api/v1/simulation/start | Create session from current warehouse and task snapshot |
| GET /api/v1/simulation/state | Read a session |
| POST /api/v1/simulation/pause, /resume, /step, /reset | Control synchronized simulation |
| GET /api/v1/analytics | Retrieve current runs, archived runs, and comparisons |
| POST /api/v1/analytics/pathfinding/compare | Record BFS/DFS/A* comparison for identical input |
| GET /api/v1/analytics/export.csv | Export analytics as CSV |

The pathfinding endpoint returns success=false for a valid but unreachable route. Pydantic validation errors, such as a blocked or out-of-bounds start/goal or a task referencing an unknown station, are returned as HTTP 422. Unknown simulation IDs are returned as HTTP 404; a conflicting simulation command can return HTTP 409.

### Source map

These links point to the implementation described above:

| Area | Source |
|---|---|
| Navigation, frontend state, sample task lifecycle | [App.tsx](../frontend/src/App.tsx), [Sidebar.tsx](../frontend/src/components/layout/Sidebar.tsx), [demoData.ts](../frontend/src/data/demoData.ts) |
| Dashboard preview, task queue, robot display | [OverviewPage.tsx](../frontend/src/pages/OverviewPage.tsx), [WarehousePreviewPanel.tsx](../frontend/src/components/dashboard/WarehousePreviewPanel.tsx), [TaskManagementPanel.tsx](../frontend/src/components/dashboard/TaskManagementPanel.tsx), [RobotStatusPanel.tsx](../frontend/src/components/dashboard/RobotStatusPanel.tsx), [AddTaskModal.tsx](../frontend/src/components/dashboard/AddTaskModal.tsx) |
| Warehouse editor, controls, canvas, validation | [WarehouseSimulationPage.tsx](../frontend/src/pages/WarehouseSimulationPage.tsx), [WarehouseControls.tsx](../frontend/src/simulation/WarehouseControls.tsx), [WarehouseToolbar.tsx](../frontend/src/simulation/WarehouseToolbar.tsx), [WarehouseGrid.ts](../frontend/src/simulation/WarehouseGrid.ts), [WarehouseCanvas.tsx](../frontend/src/simulation/WarehouseCanvas.tsx), [WarehouseInfoPanel.tsx](../frontend/src/simulation/WarehouseInfoPanel.tsx) |
| Pathfinding UI and algorithms | [PathfindingPanel.tsx](../frontend/src/simulation/PathfindingPanel.tsx), [pathfinding route](../backend/app/api/routes/pathfinding.py), [BFS](../backend/app/algorithms/bfs.py), [DFS](../backend/app/algorithms/dfs.py), [A*](../backend/app/algorithms/astar.py) |
| Allocation UI and algorithms | [TaskAllocationOptimizer.tsx](../frontend/src/components/analytics/TaskAllocationOptimizer.tsx), [optimization API routes](../backend/app/api/routes/optimization.py), [shared allocation objective](../backend/app/algorithms/allocation_problem.py), [optimizer service](../backend/app/algorithms/optimization_service.py), [genetic algorithm](../backend/app/algorithms/genetic.py), [particle swarm optimizer](../backend/app/algorithms/pso.py) |
| Simulation, dispatch, and collisions | [simulation API routes](../backend/app/api/routes/simulation.py), [simulation coordinator](../backend/app/simulation/coordination.py), [simulation models](../backend/app/models/simulation.py) |
| Analytics and CSV | [AnalyticsPage.tsx](../frontend/src/pages/AnalyticsPage.tsx), [analytics API routes](../backend/app/api/routes/analytics.py), [analytics calculations](../backend/app/analytics_service.py), [CSV export](../backend/app/analytics_export.py), [analytics models](../backend/app/models/analytics.py) |
| Health and environment configuration | [SettingsPage.tsx](../frontend/src/pages/SettingsPage.tsx), [BackendStatusCard.tsx](../frontend/src/components/BackendStatusCard.tsx), [main.py](../backend/main.py), [backend settings](../backend/app/core/config.py) |

