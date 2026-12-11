from typing import Dict
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.analysis.optimiser import allocate_interventions
from app.data_access import load_interventions

router = APIRouter(prefix="/api/optimisation", tags=["optimisation"])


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
