"""MCDA + 0/1 knapsack: exact, within budget, cost kept out of the score, and fast enough to grow."""
import random
import time
from itertools import combinations

import pytest

from app.analysis.optimiser import allocate_interventions, normalise_weights, score_intervention

W = {"urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2}


def fix(i, cost, u=3, im=3, c=3, f=3, module="aquatrace"):
    return {"id": f"F{i}", "name": f"Fix {i}", "module": module, "cost_inr": cost,
            "urgency": u, "impact": im, "confidence": c, "feasibility": f, "basis": "test"}


def brute_force_best(items, budget):
    norm = normalise_weights(W)
    best = 0.0
    for k in range(len(items) + 1):
        for g in combinations(items, k):
            if sum(i["cost_inr"] for i in g) <= budget:
                best = max(best, sum(score_intervention(i, norm) for i in g))
    return round(best, 3)


def test_a_zero_budget_funds_nothing():
    r = allocate_interventions([fix(1, 100), fix(2, 200)], budget=0, weights=W)
    assert r["selected"] == [] and r["total_cost"] == 0


def test_a_budget_above_the_total_funds_everything():
    r = allocate_interventions([fix(1, 100), fix(2, 200)], budget=10_000, weights=W)
    assert len(r["selected"]) == 2


def test_cost_is_not_part_of_the_score():
    norm = normalise_weights(W)
    assert score_intervention(fix(1, 100), norm) == score_intervention(fix(2, 9_000_000), norm)


def test_weights_are_normalised():
    assert abs(sum(normalise_weights({"urgency": 9, "impact": 1, "confidence": 0, "feasibility": 0}).values()) - 1) < 1e-3


@pytest.mark.parametrize("seed", range(25))
def test_the_choice_is_the_best_possible_within_budget(seed):
    rng = random.Random(seed)
    items = [fix(i, rng.randrange(50_000, 2_000_000, 10_000), *(rng.randint(1, 5) for _ in range(4))) for i in range(10)]
    budget = rng.randrange(500_000, 8_000_000, 50_000)
    r = allocate_interventions(items, budget=budget, weights=W)
    assert r["total_cost"] <= budget
    assert round(r["total_score"], 3) == brute_force_best(items, budget)


def test_thirty_fixes_are_handled_quickly():
    rng = random.Random(7)
    items = [fix(i, rng.randrange(50_000, 2_000_000, 1_000), *(rng.randint(1, 5) for _ in range(4))) for i in range(30)]
    t = time.time()
    r = allocate_interventions(items, budget=10_000_000, weights=W)
    assert time.time() - t < 2.0
    assert r["total_cost"] <= 10_000_000
