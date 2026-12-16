"""Bounded in-memory records for observed benchmark comparisons."""

from __future__ import annotations

from hashlib import sha256
import json
from threading import RLock

from app.models.analytics import AllocationComparisonRecord, PathfindingComparisonRecord

_lock = RLock()
_pathfinding: list[PathfindingComparisonRecord] = []
_allocation: list[AllocationComparisonRecord] = []


def fingerprint(value) -> str:
    payload = value.model_dump(mode="json", exclude={"scenario_id"}) if hasattr(value, "model_dump") else value
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return sha256(encoded.encode("utf-8")).hexdigest()


def record_pathfinding(record: PathfindingComparisonRecord) -> None:
    with _lock:
        _pathfinding.append(record)
        del _pathfinding[:-200]


def record_allocation(record: AllocationComparisonRecord) -> None:
    with _lock:
        _allocation.append(record)
        del _allocation[:-200]


def comparison_records() -> tuple[list[PathfindingComparisonRecord], list[AllocationComparisonRecord]]:
    with _lock:
        return list(_pathfinding), list(_allocation)


def clear_comparison_records() -> None:
    """Clear volatile records; primarily useful for isolated test cases."""
    with _lock:
        _pathfinding.clear()
        _allocation.clear()
