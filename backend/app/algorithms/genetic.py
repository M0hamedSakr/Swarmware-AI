"""Genetic Algorithm for one-task-per-available-robot allocation."""

from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter

import numpy as np

from app.algorithms.allocation_problem import (
    AllocationProblem,
    evaluate_assignment,
    repair_assignment,
)
from app.models.optimization import OptimizerParameters


@dataclass(slots=True)
class OptimizerOutcome:
    chromosome: np.ndarray
    fitness_history: list[float]
    steps: int
    execution_time_ms: float


def _preference_matrix(problem: AllocationProblem) -> np.ndarray:
    if not problem.task_count or not problem.robot_count:
        return np.empty((problem.robot_count, problem.task_count), dtype=np.float64)
    utility = problem.unassigned_penalties[np.newaxis, :] - problem.route_costs
    return np.where(np.isfinite(problem.distances), utility, -np.inf)


def _random_individual(problem: AllocationProblem, rng: np.random.Generator) -> np.ndarray:
    preferences = _preference_matrix(problem)
    if preferences.size:
        preferences = preferences + rng.normal(0.0, 35.0, preferences.shape)
    chromosome = np.full(problem.robot_count, -1, dtype=np.int32)
    if problem.task_count and problem.robot_count:
        for robot_index in range(problem.robot_count):
            feasible = np.flatnonzero(np.isfinite(problem.distances[robot_index]))
            if feasible.size and rng.random() < 0.8:
                chromosome[robot_index] = int(rng.choice(feasible))
    return repair_assignment(chromosome, problem, rng, preferences)


def _tournament(
    population: list[np.ndarray], scores: list[float], rng: np.random.Generator
) -> np.ndarray:
    contestants = rng.integers(0, len(population), size=min(3, len(population)))
    winner = min(contestants, key=lambda index: scores[int(index)])
    return population[int(winner)]


def _crossover(
    parent_a: np.ndarray,
    parent_b: np.ndarray,
    problem: AllocationProblem,
    rng: np.random.Generator,
) -> np.ndarray:
    if problem.robot_count == 0:
        return np.empty(0, dtype=np.int32)
    choose_a = rng.random(problem.robot_count) < 0.5
    child = np.where(choose_a, parent_a, parent_b).astype(np.int32, copy=False)
    return repair_assignment(child, problem, rng, _preference_matrix(problem))


def _mutate(
    chromosome: np.ndarray,
    problem: AllocationProblem,
    parameters: OptimizerParameters,
    rng: np.random.Generator,
) -> np.ndarray:
    mutated = chromosome.copy()
    for robot_index in range(problem.robot_count):
        if rng.random() >= parameters.mutation_rate:
            continue
        feasible = np.flatnonzero(np.isfinite(problem.distances[robot_index])).tolist()
        choices = [-1, *feasible]
        mutated[robot_index] = int(rng.choice(choices))
    preferences = _preference_matrix(problem)
    if preferences.size:
        preferences = preferences + rng.normal(0.0, 15.0, preferences.shape)
    return repair_assignment(mutated, problem, rng, preferences)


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

    population_size = parameters.population_size
    population: list[np.ndarray] = []
    # Seed one feasible cost-aware candidate, then add randomized chromosomes.
    population.append(
        repair_assignment(
            np.full(problem.robot_count, -1, dtype=np.int32),
            problem,
            rng,
            _preference_matrix(problem),
        )
    )
    while len(population) < population_size:
        population.append(_random_individual(problem, rng))

    def fitness(chromosome: np.ndarray) -> float:
        return evaluate_assignment(chromosome, problem).fitness

    scores = [fitness(individual) for individual in population]
    best_index = int(np.argmin(scores))
    best = population[best_index].copy()
    best_score = scores[best_index]
    history = [best_score]
    elite_count = max(1, min(3, population_size // 10))

    for _generation in range(parameters.generations):
        ordered = sorted(range(population_size), key=lambda index: scores[index])
        next_population = [population[index].copy() for index in ordered[:elite_count]]
        while len(next_population) < population_size:
            parent_a = _tournament(population, scores, rng)
            parent_b = _tournament(population, scores, rng)
            child = _crossover(parent_a, parent_b, problem, rng)
            child = _mutate(child, problem, parameters, rng)
            next_population.append(child)

        population = next_population
        scores = [fitness(individual) for individual in population]
        generation_best = int(np.argmin(scores))
        if scores[generation_best] < best_score:
            best = population[generation_best].copy()
            best_score = scores[generation_best]
        history.append(best_score)

    return OptimizerOutcome(
        chromosome=best,
        fitness_history=history,
        steps=parameters.generations,
        execution_time_ms=(perf_counter() - started_at) * 1000,
    )
