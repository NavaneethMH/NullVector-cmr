from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from app.analysis.optimiser import allocate_interventions
from app.auth.supabase_auth import verify_supabase_token
from app.data_access import load_interventions

router = APIRouter(prefix="/api/optimisation", tags=["optimisation"])

_SAVED_SCENARIOS: List[Dict[str, Any]] = []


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


@router.get("/scenarios")
def list_scenarios(user: dict = Depends(verify_supabase_token)):
    return {"scenarios": [s for s in _SAVED_SCENARIOS if s.get("owner_sub") == user.get("sub")]}


@router.post("/scenarios")
def save_scenario(req: ScenarioCreateRequest, user: dict = Depends(verify_supabase_token)):
    items = load_interventions()
    try:
        result = allocate_interventions(items, budget=req.budget, weights=req.weights)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    entry = {
        "id": f"SCN-{len(_SAVED_SCENARIOS) + 1:03d}",
        "owner_sub": user.get("sub"),
        "name": req.name.strip(),
        "budget": req.budget,
        "total_cost": result["total_cost"],
        "utilisation_pct": result["utilisation_pct"],
        "selected_count": len(result["selected"]),
        "total_score": result["total_score"],
    }
    _SAVED_SCENARIOS.append(entry)
    return entry
