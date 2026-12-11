"""Intervention Optimizer using Google OR-Tools (0-1 knapsack).

The model maximises expected *planning* benefit subject to a budget.

HONESTY NOTE: benefit scores are transparent estimates derived from risk
severity, urgency and feasibility - they are NOT verified real-world
environmental impact.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional

from ortools.linear_solver import pywraplp

MODULE_MULTIPLIERS: Dict[str, float] = {"methane": 1.0, "aqua": 1.0, "mine": 1.0}

DISCLAIMER = (
    "Optimised plan based on estimated benefit scores. "
    "Estimated benefits are planning estimates, not verified environmental outcomes."
)


@dataclass
class Candidate:
    intervention_id: int
    site_id: int
    site_name: str
    module: str
    intervention_type: str
    cost: float
    benefit_score: float
    feasibility: float
    urgency: float
    risk_level: Optional[str] = None
    risk_score: float = 0.0

    @property
    def effective_benefit(self) -> float:
        """Benefit adjusted by feasibility and urgency (all transparent inputs)."""
        return round(self.benefit_score * (0.6 + 0.25 * self.feasibility + 0.15 * self.urgency), 4)


@dataclass
class OptimizeResult:
    solver_status: str
    budget: float
    total_cost: float
    remaining_budget: float
    expected_benefit: float
    selected: List[Candidate] = field(default_factory=list)
    unselected: List[Candidate] = field(default_factory=list)
    explanation: str = ""


def optimize(
    candidates: List[Candidate],
    budget: float,
    module_weights: Optional[Dict[str, float]] = None,
    min_feasibility: float = 0.0,
    max_items: Optional[int] = None,
) -> OptimizeResult:
    """Solve the knapsack with OR-Tools; falls back to greedy if solver fails."""
    weights = module_weights or MODULE_MULTIPLIERS
    pool = [c for c in candidates if c.feasibility >= min_feasibility and c.cost > 0]
    if not pool:
        return OptimizeResult(
            solver_status="NO_CANDIDATES", budget=budget, total_cost=0,
            remaining_budget=budget, expected_benefit=0,
            explanation="No interventions matched the filters.",
        )

    def benefit(c: Candidate) -> float:
        return c.effective_benefit * weights.get(c.module, 1.0)

    solver = pywraplp.Solver.CreateSolver("SCIP") or pywraplp.Solver.CreateSolver("CBC")
    if solver is None:  # pragma: no cover - environment dependent
        return _greedy(pool, budget, benefit, max_items)

    x = [solver.BoolVar(f"x_{i}") for i in range(len(pool))]
    # Scale to integers (benefit in milli-units) because some solvers dislike
    # tiny floating objective coefficients.
    objective = solver.Objective()
    for i, c in enumerate(pool):
        objective.SetCoefficient(x[i], int(round(benefit(c) * 1000)))
    objective.SetMaximization()

    budget_constraint = solver.Constraint(0, float(budget))
    for i, c in enumerate(pool):
        budget_constraint.SetCoefficient(x[i], float(c.cost))

    if max_items is not None:
        items_constraint = solver.Constraint(0, int(max_items))
        for xi in x:
            items_constraint.SetCoefficient(xi, 1)

    status = solver.Solve()
    status_map = {
        pywraplp.Solver.OPTIMAL: "OPTIMAL",
        pywraplp.Solver.FEASIBLE: "FEASIBLE",
        pywraplp.Solver.INFEASIBLE: "INFEASIBLE",
        pywraplp.Solver.UNBOUNDED: "UNBOUNDED",
    }
    if status not in (pywraplp.Solver.OPTIMAL, pywraplp.Solver.FEASIBLE):
        return _greedy(pool, budget, benefit, max_items)

    selected: List[Candidate] = []
    unselected: List[Candidate] = []
    total_cost = 0.0
    total_benefit = 0.0
    for i, c in enumerate(pool):
        if x[i].solution_value() > 0.5:
            c.risk_score = c.risk_score
            selected.append(c)
            total_cost += c.cost
            total_benefit += benefit(c)
        else:
            unselected.append(c)

    selected.sort(key=lambda c: benefit(c), reverse=True)
    explanation = (
        f"OR-Tools selected {len(selected)} of {len(pool)} interventions using "
        f"{total_cost:,.0f} of {budget:,.0f} budget. Selection maximises the sum of "
        "risk-weighted estimated benefits subject to the budget constraint. "
        + DISCLAIMER
    )
    return OptimizeResult(
        solver_status=status_map.get(status, "UNKNOWN"),
        budget=budget,
        total_cost=round(total_cost, 2),
        remaining_budget=round(budget - total_cost, 2),
        expected_benefit=round(total_benefit, 2),
        selected=selected,
        unselected=unselected,
        explanation=explanation,
    )


def _greedy(pool: List[Candidate], budget: float, benefit, max_items: Optional[int]) -> OptimizeResult:
    """Deterministic greedy fallback: best benefit/cost ratio first."""
    ranked = sorted(pool, key=lambda c: benefit(c) / c.cost, reverse=True)
    selected: List[Candidate] = []
    spent = 0.0
    gained = 0.0
    for c in ranked:
        if spent + c.cost <= budget and (max_items is None or len(selected) < max_items):
            selected.append(c)
            spent += c.cost
            gained += benefit(c)
    unselected = [c for c in pool if c not in selected]
    return OptimizeResult(
        solver_status="GREEDY_FALLBACK",
        budget=budget,
        total_cost=round(spent, 2),
        remaining_budget=round(budget - spent, 2),
        expected_benefit=round(gained, 2),
        selected=selected,
        unselected=unselected,
        explanation="Solver unavailable; greedy benefit/cost fallback applied. " + DISCLAIMER,
    )