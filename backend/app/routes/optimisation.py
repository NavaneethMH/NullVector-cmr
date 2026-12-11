from typing import Dict, Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.analysis.optimiser import allocate_interventions
from app.auth.supabase_auth import verify_supabase_token
from app.data_access import load_interventions
from app.db.models import SavedScenario
from app.db.readonly import is_read_only, require_writable
from app.db.session import get_db

router = APIRouter(prefix="/api/optimisation", tags=["optimisation"])


class ScenarioCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    budget: int = Field(..., ge=0)
    weights: Dict[str, float]


class AllocateRequest(BaseModel):
    budget: int = Field(..., ge=0, description="Available budget in INR")
    weights: Dict[str, float] = Field(
        default={"urgency": 0.25, "impact": 0.25, "confidence": 0.25, "feasibility": 0.25}
    )


@router.get("/interventions")
def get_interventions():
    items = load_interventions()
    return {
        "interventions": items,
        "evidence": {
            "class": "MODELLED",
            "source": "Team estimates (interventions.csv)",
            "limitations": "Costs and 1-5 ratings are team estimates for decision support.",
        },
    }


@router.post("/allocate")
def post_allocate(req: AllocateRequest):
    items = load_interventions()
    try:
        result = allocate_interventions(items, budget=req.budget, weights=req.weights)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        **result,
        "evidence": {
            "class": "MODELLED",
            "source": "Weighted MCDA + 0/1 Knapsack",
            "limitations": "Prioritisation depends on estimated ratings, costs, and user-chosen weights.",
        },
    }


class SweepRequest(BaseModel):
    weights: Dict[str, float] = Field(
        default={"urgency": 0.25, "impact": 0.25, "confidence": 0.25, "feasibility": 0.25}
    )
    steps: int = Field(24, ge=2, le=60, description="Number of budget levels to try")
    max_budget: Optional[int] = Field(None, ge=1, description="Highest budget to try; default is the cost of every fix")


@router.post("/sweep")
def post_sweep(req: SweepRequest):
    """Run the same allocation at a range of budgets, so the page can show
    how much extra score each extra rupee buys (diminishing returns)."""
    items = load_interventions()
    full_cost = sum(int(i["cost_inr"]) for i in items)
    top = req.max_budget or full_cost
    budgets = sorted({round(top * k / (req.steps - 1)) for k in range(req.steps)})
    points = []
    try:
        for b in budgets:
            r = allocate_interventions(items, budget=b, weights=req.weights)
            points.append(
                {
                    "budget": b,
                    "total_cost": r["total_cost"],
                    "total_score": r["total_score"],
                    "selected_count": len(r["selected"]),
                    "by_module": {m: v["cost_inr"] for m, v in r["module_breakdown"].items()},
                }
            )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "full_cost": full_cost,
        "max_score": points[-1]["total_score"] if top >= full_cost else None,
        "points": points,
        "evidence": {
            "class": "MODELLED",
            "source": "Weighted MCDA + 0/1 Knapsack, repeated at each budget level",
            "limitations": "Same estimated ratings and costs as the allocation; budget levels are evenly spaced samples.",
        },
    }


def _to_dict(row: SavedScenario) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "budget": row.budget,
        "total_cost": row.total_cost,
        "utilisation_pct": row.utilisation_pct,
        "selected_count": row.selected_count,
        "total_score": row.total_score,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/scenarios")
def list_scenarios(
    user: dict = Depends(verify_supabase_token),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(SavedScenario)
        .filter(SavedScenario.owner_sub == user["sub"])
        .order_by(SavedScenario.created_at.desc())
        .all()
    )
    return {"scenarios": [_to_dict(r) for r in rows], "read_only": is_read_only()}


@router.post("/scenarios")
def save_scenario(
    req: ScenarioCreateRequest,
    _writable: None = Depends(require_writable),
    user: dict = Depends(verify_supabase_token),
    db: Session = Depends(get_db),
):
    items = load_interventions()
    try:
        result = allocate_interventions(items, budget=req.budget, weights=req.weights)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    row = SavedScenario(
        id=f"SCN-{uuid.uuid4().hex[:8]}",
        owner_sub=user["sub"],
        name=req.name.strip(),
        budget=req.budget,
        weights=req.weights,
        total_cost=result["total_cost"],
        utilisation_pct=result["utilisation_pct"],
        selected_count=len(result["selected"]),
        total_score=result["total_score"],
    )
    db.add(row)
    db.flush()
    return _to_dict(row)
