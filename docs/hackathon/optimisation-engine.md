# 05 — Optimisation Engine

## What it does, in one sentence

Given a list of possible actions with a cost and some 1–5 ratings, plus a budget, it picks the set of actions that gives the most total "value" without going over budget.

## Step 1: Score each intervention (MCDA, weighted sum)

1. Convert each 1–5 rating to 0–1: `normalised = (rating - 1) / 4`
2. Multiply by the user's weights (the server rescales them so they add up to 1) and add them:

```
score = w_urgency*urgency + w_impact*impact + w_confidence*confidence + w_feasibility*feasibility
```

Cost is **not** in the score. Cost is handled by the budget in step 2. Putting it in both places would count it twice.

## Step 2: Pick under budget (0/1 knapsack)

- For each intervention, choose `x = 1` (do it) or `x = 0` (skip).
- Maximise `sum(score * x)`
- Subject to `sum(cost * x) <= budget`

This is a tiny problem (about 10 items), which Google OR-Tools solves instantly. A plain Python brute force over all 2^10 = 1024 combinations would also work and is easier to explain.

## Step 3: Explain the result

For each intervention, give one reason:
- Selected → name its highest-weighted strong rating, e.g. "High urgency, low cost".
- Not selected → "Lower score than X" or "Did not fit in the remaining budget".

## Honest limits (put these on the page)

- The ratings and costs are **team estimates**, not measured data. Label the output MODELLED.
- The weights are a value judgement. That's why users can change them with sliders.
- The engine compares *actions*, not pollution levels. It never adds methane to nitrate to NDVI.

## Minimal Python (beginner version)

```python
from itertools import combinations

def score(item, w):
    norm = lambda r: (r - 1) / 4
    return (w["urgency"] * norm(item["urgency"])
          + w["impact"] * norm(item["impact"])
          + w["confidence"] * norm(item["confidence"])
          + w["feasibility"] * norm(item["feasibility"]))

def allocate(items, budget, w):
    for it in items:
        it["score"] = round(score(it, w), 3)

    best, best_total = [], 0
    # try every possible group of interventions
    for size in range(len(items) + 1):
        for group in combinations(items, size):
            cost = sum(i["cost"] for i in group)
            total = sum(i["score"] for i in group)
            if cost <= budget and total > best_total:
                best, best_total = list(group), total
    return best, best_total
```

Brute force is fine up to about 15–18 items. Beyond that, switch to OR-Tools (`ortools.linear_solver` with integer variables).
