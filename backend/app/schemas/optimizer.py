"""Schemas for the Intervention Optimizer and what-if simulation."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class OptimizeRequest(BaseModel):
    budget: float = Field(..., gt=0, description="Available intervention budget")
    module: Optional[str] = Field(None, pattern="^(methane|aqua|mine)$")
    min_feasibility: float = Field(0.0, ge=0, le=1)
    max_items: Optional[int] = Field(None, ge=1)
    include_completed: bool = False


class SelectedIntervention(BaseModel):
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
    selection_reason: str = ""


class OptimizeResponse(BaseModel):
    run_id: Optional[int] = None
    budget: float
    total_cost: float
    remaining_budget: float
    expected_benefit_score: float
    selected: List[SelectedIntervention]
    unselected: List[SelectedIntervention]
    explanation: str
    solver_status: str
    is_estimate: bool = True


class WhatIfRequest(BaseModel):
    budget: float = Field(..., gt=0)
    methane_weight: float = Field(1.0, ge=0)
    aqua_weight: float = Field(1.0, ge=0)
    mine_weight: float = Field(1.0, ge=0)
    intervention_efficiency_delta: float = Field(0.0, ge=-0.5, le=0.5, description="Simulated % change in benefit per intervention")


class ScenarioSummary(BaseModel):
    budget: float
    total_cost: float
    expected_benefit_score: float
    selected_count: int
    remaining_budget: float
    module_breakdown: Dict[str, float]
    disclaimer: str = "Simulated planning scenario - not a forecast of measured environmental outcomes."