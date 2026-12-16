"""Discrete Particle Swarm Optimization for task-to-robot allocation."""

from __future__ import annotations

from time import perf_counter

import numpy as np

from app.algorithms.allocation_problem import (
    AllocationProblem,
    evaluate_assignment,
    repair_assignment,
)
from app.algorithms.genetic import OptimizerOutcome
from app.models.optimization import OptimizerParameters


def _decode_position(position: np.ndarray, problem: AllocationProblem) -> np.ndarray:
    """Decode continuous edge-preference scores into a valid discrete matching.

    Each matrix cell is a particle's preference for assigning one robot/task
    pair. Sorting those edge scores gives discrete task choices; an augmenting
    matching repair enforces unique tasks and one task per robot.
    """
    chromosome = np.full(problem.robot_count, -1, dtype=np.int32)
    if not problem.robot_count or not problem.task_count:
        return chromosome
    edges: list[tuple[float, int, int]] = []
    for robot_index in range(problem.robot_count):
        for task_index in range(problem.task_count):
            if np.isfinite(problem.distances[robot_index, task_index]):
                edges.append((float(position[robot_index, task_index]), robot_index, task_index))
    edges.sort(reverse=True)
    used_robots: set[int] = set()
    used_tasks: set[int] = set()
    for _score, robot_index, task_index in edges:
        if robot_index in used_robots or task_index in used_tasks:
            continue
        chromosome[robot_index] = task_index
        used_robots.add(robot_index)
        used_tasks.add(task_index)
    return repair_assignment(chromosome, problem, preference_matrix=position)


def optimize(
    problem: AllocationProblem, parameters: OptimizerParameters
) -> OptimizerOutcome:
    started_at = perf_counter()
    rng = np.random.default_rng(parameters.seed)
    if problem.robot_count == 0 or problem.task_count == 0:
        candidate = np.full(problem.robot_count, -1, dtype=np.int32)
        metrics = evaluate_assignment(candidate, problem)
        return OptimizerOutcome(
            chromosome=candidate,
            fitness_history=[metrics.fitness],
            steps=0,
            execution_time_ms=(perf_counter() - started_at) * 1000,
        )

    shape = (problem.robot_count, problem.task_count)
    finite_utilities = problem.unassigned_penalties[np.newaxis, :] - problem.route_costs
    finite_mask = np.isfinite(problem.distances)
    finite_values = np.abs(finite_utilities[finite_mask])
    scale = max(1.0, float(np.max(finite_values)) if finite_values.size else 1.0)
    base_position = np.where(finite_mask, finite_utilities / scale, -2.0)

    particle_count = parameters.population_size
    positions = rng.normal(0.0, 0.35, size=(particle_count, *shape))
    positions[0] = base_position
    velocities = rng.normal(0.0, 0.08, size=(particle_count, *shape))
    velocities[0] = 0.0

    personal_positions = positions.copy()
    personal_chromosomes = [
        _decode_position(positions[index], problem) for index in range(particle_count)
    ]
    personal_scores = np.array(
        [evaluate_assignment(chromosome, problem).fitness for chromosome in personal_chromosomes],
        dtype=np.float64,
    )
    global_index = int(np.argmin(personal_scores))
    global_position = personal_positions[global_index].copy()
    global_chromosome = personal_chromosomes[global_index].copy()
    global_score = float(personal_scores[global_index])
    history = [global_score]

    for _iteration in range(parameters.iterations):
        r1 = rng.random(size=positions.shape)
        r2 = rng.random(size=positions.shape)
        # Continuous PSO's inertia, cognitive, and social terms update edge
        # preference scores. Their rank order is decoded to a discrete,
        # one-task-per-robot matching on every iteration.
        velocities = (
            parameters.inertia_weight * velocities
            + parameters.cognitive_weight * r1 * (personal_positions - positions)
            + parameters.social_weight * r2 * (global_position[np.newaxis, ...] - positions)
        )
        velocities = np.clip(velocities, -2.0, 2.0)
        positions = np.clip(positions + velocities, -4.0, 4.0)

        for particle_index in range(particle_count):
            chromosome = _decode_position(positions[particle_index], problem)
            score = evaluate_assignment(chromosome, problem).fitness
            if score < personal_scores[particle_index]:
                personal_scores[particle_index] = score
                personal_positions[particle_index] = positions[particle_index].copy()
                personal_chromosomes[particle_index] = chromosome.copy()
            if score < global_score:
                global_score = score
                global_position = positions[particle_index].copy()
                global_chromosome = chromosome.copy()
        history.append(global_score)

    return OptimizerOutcome(
        chromosome=global_chromosome,
        fitness_history=history,
        steps=parameters.iterations,
        execution_time_ms=(perf_counter() - started_at) * 1000,
    )
