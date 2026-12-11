"""Intervention Optimizer endpoints."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.intervention import Intervention
from app.models.monitored_site import MonitoredSite
from app.models.optimisation_run import OptimisationRun
from app.modules.optimizer.solver import Candidate, optimize
from app.schemas.optimizer import (
    OptimizeRequest,
    OptimizeResponse,
    ScenarioSummary,
    SelectedIntervention,
    WhatIfRequest,
)

router = APIRouter()


def _candidates(db: Session, module: str | None = None, include_completed: bool = False) -> List[Candidate]:
    q = db.query(Intervention, MonitoredSite).join(MonitoredSite, Intervention.site_id == MonitoredSite.id)
    if not include_completed:
        q = q.filter(Intervention.status == "proposed")
    if module:
        q = q.filter(MonitoredSite.module == module)
    out = []
    for i, s in q.all():
        out.append(Candidate(
            intervention_id=i.id, site_id=s.id, site_name=s.name, module=s.module,
            intervention_type=i.intervention_type, cost=float(i.cost),
            benefit_score=float(i.benefit_score), feasibility=float(i.feasibility or 0.5),
            urgency=float(i.urgency or 0.5),
        ))
    return out


def _to_selected(c: Candidate, reason: str = "") -> SelectedIntervention:
    return SelectedIntervention(
        intervention_id=c.intervention_id, site_id=c.site_id, site_name=c.site_name,
        module=c.module, intervention_type=c.intervention_type, cost=c.cost,
        benefit_score=c.effective_benefit, feasibility=c.feasibility, urgency=c.urgency,
        selection_reason=reason,
    )


@router.post("/run", response_model=OptimizeResponse)
def run(payload: OptimizeRequest, db: Session = Depends(get_db)) -> OptimizeResponse:
    candidates = _candidates(db, payload.module, payload.include_completed)
    result = optimize(candidates, payload.budget, min_feasibility=payload.min_feasibility,
                      max_items=payload.max_items)
    run_record = OptimisationRun(
        budget=payload.budget, total_cost=result.total_cost,
        remaining_budget=result.remaining_budget, expected_benefit_score=result.expected_benefit,
        status="completed", result={
            "selected": [c.intervention_id for c in result.selected],
            "solver_status": result.solver_status,
            "explanation": result.explanation,
        },
    )
    db.add(run_record)
    db.commit()
    db.refresh(run_record)

    return OptimizeResponse(
        run_id=run_record.id, budget=result.budget, total_cost=result.total_cost,
        remaining_budget=result.remaining_budget,
        expected_benefit_score=result.expected_benefit,
        selected=[_to_selected(c, "Selected by OR-Tools: best risk-weighted benefit within budget.")
                  for c in result.selected],
        unselected=[_to_selected(c, "Not selected: budget or lower benefit.") for c in result.unselected[:30]],
        explanation=result.explanation, solver_status=result.solver_status,
    )


def _scenario(candidates: List[Candidate], budget: float, weights: Dict[str, float],
              efficiency_delta: float) -> ScenarioSummary:
    from app.modules.optimizer.solver import optimize as run_opt

    adjusted = []
    for c in candidates:
        factor = 1.0 + efficiency_delta
        adjusted.append(Candidate(
            intervention_id=c.intervention_id, site_id=c.site_id, site_name=c.site_name,
            module=c.module, intervention_type=c.intervention_type, cost=c.cost,
            benefit_score=min(100.0, c.benefit_score * factor),
            feasibility=c.feasibility, urgency=c.urgency,
        ))
    result = run_opt(adjusted, budget, module_weights=weights)
    breakdown: Dict[str, float] = {}
    for c in result.selected:
        breakdown[c.module] = round(breakdown.get(c.module, 0.0) + c.effective_benefit, 2)
    return ScenarioSummary(
        budget=budget, total_cost=result.total_cost,
        expected_benefit_score=result.expected_benefit,
        selected_count=len(result.selected), remaining_budget=result.remaining_budget,
        module_breakdown=breakdown,
    )


@router.post("/what-if")
def what_if(payload: WhatIfRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    candidates = _candidates(db)
    baseline = _scenario(candidates, payload.budget, {"methane": 1, "aqua": 1, "mine": 1}, 0.0)
    scenario = _scenario(
        candidates, payload.budget,
        {"methane": payload.methane_weight, "aqua": payload.aqua_weight, "mine": payload.mine_weight},
        payload.intervention_efficiency_delta,
    )
    return {
        "baseline": baseline.model_dump(),
        "scenario": scenario.model_dump(),
        "delta_benefit": round(scenario.expected_benefit_score - baseline.expected_benefit_score, 2),
        "delta_cost": round(scenario.total_cost - baseline.total_cost, 2),
        "disclaimer": "Simulated planning scenario using adjusted weights. NOT a forecast of measured environmental outcomes.",
        "inputs": payload.model_dump(),
    }


@router.get("/curve")
def budget_curve(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Expected benefit as a function of budget (does not persist runs)."""
    candidates = _candidates(db)
    if not candidates:
        return []
    max_budget = float(sum(c.cost for c in candidates))
    points = []
    for i in range(1, 17):
        budget = max_budget * i / 16
        result = optimize(candidates, budget)
        points.append({
            "budget": round(budget, 2),
            "benefit": round(result.expected_benefit, 3),
            "selected": len(result.selected),
        })
    return points


@router.get("/runs")
def runs(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(OptimisationRun).order_by(OptimisationRun.created_at.desc()).limit(20).all()
    return [
        {
            "id": r.id, "budget": float(r.budget), "total_cost": float(r.total_cost),
            "remaining_budget": float(r.remaining_budget),
            "expected_benefit_score": float(r.expected_benefit_score),
            "status": r.status, "created_at": r.created_at.isoformat() if r.created_at else None,
            "result": r.result,
        }
        for r in rows
    ]