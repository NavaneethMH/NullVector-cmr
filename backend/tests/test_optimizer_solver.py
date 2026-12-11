"""Pure unit tests for the OR-Tools knapsack model."""

from app.modules.optimizer.solver import Candidate, optimize


def _c(i, cost, benefit, feasibility=0.8, urgency=0.6, module="methane"):
    return Candidate(
        intervention_id=i, site_id=i, site_name=f"Site {i}", module=module,
        intervention_type="test", cost=cost, benefit_score=benefit,
        feasibility=feasibility, urgency=urgency,
    )


def test_knapsack_respects_budget():
    candidates = [_c(1, 100, 10), _c(2, 200, 30), _c(3, 300, 35), _c(4, 400, 50)]
    result = optimize(candidates, budget=500)
    assert result.total_cost <= 500
    # best value within 500 is item 2 + 3 (cost 500, benefit 65) or 1+3 (400,45) or 4+1 (500,60)
    assert result.total_cost == 500
    assert {c.intervention_id for c in result.selected} == {2, 3}


def test_knapsack_selects_highest_benefit():
    candidates = [_c(1, 100, 5), _c(2, 100, 50), _c(3, 100, 10)]
    result = optimize(candidates, budget=200)
    ids = {c.intervention_id for c in result.selected}
    # optimal pair is the two highest-benefit items (50 + 10)
    assert ids == {2, 3}
    assert result.expected_benefit > 0


def test_knapsack_max_items():
    candidates = [_c(i, 100, 10 + i) for i in range(1, 6)]
    result = optimize(candidates, budget=10_000, max_items=2)
    assert len(result.selected) == 2
    assert {c.intervention_id for c in result.selected} == {4, 5}


def test_knapsack_feasibility_filter():
    candidates = [_c(1, 100, 50, feasibility=0.1), _c(2, 100, 10, feasibility=0.9)]
    result = optimize(candidates, budget=10_000, min_feasibility=0.5)
    assert [c.intervention_id for c in result.selected] == [2]


def test_knapsack_no_candidates():
    result = optimize([], budget=1000)
    assert result.solver_status == "NO_CANDIDATES"
    assert result.selected == []


def test_budget_infeasible_for_any_item():
    result = optimize([_c(1, 500, 10)], budget=100)
    assert result.selected == []
    assert result.remaining_budget == 100