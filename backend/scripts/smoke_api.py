"""Exercise the running SwarmWare HTTP API using only Python's standard library.

Run the backend first, then execute:
    python scripts/smoke_api.py

Set SWARMWARE_API_URL to target a different local API origin.
"""

from __future__ import annotations

import json
import os
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen


BASE_URL = os.environ.get("SWARMWARE_API_URL", "http://127.0.0.1:8000").rstrip("/")
API_PREFIX = "/api/v1"
checks = 0


def call(method: str, path: str, payload: object | None = None, *, headers: dict[str, str] | None = None):
    body = None if payload is None else json.dumps(payload).encode("utf-8")
    request_headers = {"Accept": "application/json", **(headers or {})}
    if body is not None:
        request_headers["Content-Type"] = "application/json"
    request = Request(f"{BASE_URL}{path}", data=body, headers=request_headers, method=method)
    for attempt in range(3):
        try:
            with urlopen(request, timeout=15) as response:
                return response.status, response.headers, response.read()
        except HTTPError as error:
            return error.code, error.headers, error.read()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(0.5)


def expect(method: str, path: str, status: int, payload: object | None = None, *, headers: dict[str, str] | None = None):
    global checks
    actual, response_headers, body = call(method, path, payload, headers=headers)
    assert actual == status, f"{method} {path}: expected HTTP {status}, got {actual}: {body[:500]!r}"
    checks += 1
    return response_headers, body


def json_body(body: bytes):
    return json.loads(body.decode("utf-8"))


def main() -> None:
    try:
        _, root = expect("GET", "/health", 200)
        assert json_body(root)["status"] == "ok"
        _, versioned = expect("GET", f"{API_PREFIX}/health", 200)
        assert json_body(versioned)["status"] == "ok"

        cors_headers, _ = expect(
            "OPTIONS",
            f"{API_PREFIX}/pathfinding/find",
            200,
            headers={
                "Origin": "http://127.0.0.1:5173",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        assert cors_headers.get("Access-Control-Allow-Origin") == "http://127.0.0.1:5173"

        search_warehouse = {"rows": 5, "cols": 5, "blocked_cells": [{"row": 2, "col": 2}]}
        search = {
            "algorithm": "astar",
            "warehouse": search_warehouse,
            "start": {"row": 0, "col": 0},
            "goal": {"row": 4, "col": 4},
        }
        _, path_result = expect("POST", f"{API_PREFIX}/pathfinding/find", 200, search)
        assert json_body(path_result)["success"] is True
        invalid = {**search, "goal": {"row": 5, "col": 0}}
        expect("POST", f"{API_PREFIX}/pathfinding/find", 422, invalid)
        unreachable = {
            **search,
            "warehouse": {"rows": 3, "cols": 3, "blocked_cells": [
                {"row": 0, "col": 1}, {"row": 1, "col": 0}, {"row": 1, "col": 1}
            ]},
            "start": {"row": 0, "col": 0},
            "goal": {"row": 2, "col": 2},
        }
        _, unreachable_result = expect("POST", f"{API_PREFIX}/pathfinding/find", 200, unreachable)
        assert json_body(unreachable_result)["success"] is False

        rows, cols = 6, 8
        cells = [["EMPTY" for _ in range(cols)] for _ in range(rows)]
        cells[2][1] = "PICKUP"
        cells[2][6] = "DROPOFF"
        warehouse = {
            "rows": rows,
            "cols": cols,
            "cells": cells,
            "pickup_points": [{"id": "P1", "type": "PICKUP", "row": 2, "col": 1}],
            "dropoff_points": [{"id": "D1", "type": "DROPOFF", "row": 2, "col": 6}],
            "robots": [{"id": "R1", "row": 0, "col": 0, "battery": 90, "status": "AVAILABLE", "current_task_id": None}],
        }
        task = {"id": "T1", "pickup_location": "P1", "dropoff_location": "D1", "priority": "High", "status": "Pending"}
        optimizer_request = {
            "warehouse": warehouse,
            "tasks": [task],
            "parameters": {"population_size": 4, "generations": 1, "iterations": 1, "seed": 13},
            "scenario_id": "phase08-http-smoke",
        }
        for algorithm in ("ga", "pso"):
            _, result = expect("POST", f"{API_PREFIX}/optimization/{algorithm}", 200, optimizer_request)
            assert json_body(result)["successful_assignments"] == 1
        _, comparison = expect("POST", f"{API_PREFIX}/optimization/compare", 200, optimizer_request)
        assert {"ga", "pso", "winner"}.issubset(json_body(comparison))

        comparison_request = {
            "scenario_id": "phase08-http-smoke",
            "warehouse": {"rows": 5, "cols": 5, "blocked_cells": []},
            "start": {"row": 0, "col": 0},
            "goal": {"row": 4, "col": 4},
        }
        _, comparison_record = expect(
            "POST", f"{API_PREFIX}/analytics/pathfinding/compare", 200, comparison_request
        )
        assert len(json_body(comparison_record)["results"]) == 3

        start_request = {
            "warehouse": warehouse,
            "tasks": [{**task, "created_at": "2026-12-16T12:00:00Z"}],
            "pathfinding_algorithm": "astar",
            "allocation_algorithm": "PSO",
            "speed_ms": 100,
            "scenario_id": "phase08-http-smoke",
        }
        _, started = expect("POST", f"{API_PREFIX}/simulation/start", 200, start_request)
        simulation_id = json_body(started)["simulation_id"]
        command = {"simulation_id": simulation_id}
        _, state = expect("GET", f"{API_PREFIX}/simulation/state?simulation_id={simulation_id}", 200)
        assert json_body(state)["simulation_id"] == simulation_id
        _, paused = expect("POST", f"{API_PREFIX}/simulation/pause", 200, command)
        assert json_body(paused)["status"] == "PAUSED"
        _, resumed = expect("POST", f"{API_PREFIX}/simulation/resume", 200, command)
        assert json_body(resumed)["status"] == "RUNNING"
        _, stepped = expect("POST", f"{API_PREFIX}/simulation/step", 200, command)
        assert json_body(stepped)["tick"] == 1
        _, reset = expect("POST", f"{API_PREFIX}/simulation/reset", 200, command)
        assert json_body(reset)["tick"] == 0
        expect("GET", f"{API_PREFIX}/simulation/state?simulation_id=missing-phase08-session", 404)

        _, analytics = expect("GET", f"{API_PREFIX}/analytics", 200)
        assert "current_runs" in json_body(analytics)
        csv_headers, csv_data = expect("GET", f"{API_PREFIX}/analytics/export.csv", 200)
        assert "text/csv" in csv_headers.get("Content-Type", "")
        assert b"scenario_id" in csv_data.splitlines()[0]
    except (AssertionError, OSError, TimeoutError) as error:
        raise SystemExit(f"API smoke check failed after {checks} checks: {error}") from error

    print(f"PASS: {checks} HTTP requests and response checks against {BASE_URL}")


if __name__ == "__main__":
    main()
