"""Cross-module environmental intelligence engine.

Standardises risk signals from the three modules into a common 0-100 scale,
computes an explainable priority score, and detects emerging hotspots.

Nothing here invents measurements: every score is derived from stored
observations / model predictions and is returned together with its factors.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional

DEFAULT_WEIGHTS: Dict[str, float] = {
    "severity": 0.30,
    "urgency": 0.20,
    "impact": 0.20,
    "exposure": 0.10,
    "confidence": 0.10,
    "feasibility": 0.10,
}

FACTOR_LABELS = {
    "severity": "Severity of the environmental signal",
    "urgency": "Urgency (rate of change / criticality)",
    "impact": "Potential environmental impact",
    "exposure": "Population or ecosystem exposure (where supported)",
    "confidence": "Evidence confidence",
    "feasibility": "Intervention feasibility",
}


def risk_level_from_score(score: float) -> str:
    """Single source of truth for risk bands shared by all modules."""
    if score >= 75:
        return "critical"
    if score >= 55:
        return "high"
    if score >= 30:
        return "medium"
    return "low"


def normalise(value: float, lo: float, hi: float) -> float:
    """Min-max normalise into 0..1 with clamping."""
    if hi <= lo:
        return 0.0
    return max(0.0, min(1.0, (value - lo) / (hi - lo)))


def weighted_score(factors: Dict[str, float], weights: Optional[Dict[str, float]] = None) -> float:
    """Weighted average of factor values (each 0..1) scaled to 0..100."""
    w = weights or DEFAULT_WEIGHTS
    total_w = sum(w.get(k, 0) for k in factors) or 1.0
    acc = sum(factors[k] * w.get(k, 0) for k in factors)
    return round((acc / total_w) * 100, 2)


@dataclass
class ScoreFactor:
    factor: str
    raw_value: Optional[float]
    normalised: float
    weight: float
    contribution: float
    explanation: str


@dataclass
class PriorityResult:
    score: float
    risk_level: str
    factors: List[ScoreFactor] = field(default_factory=list)

    def as_dict(self) -> Dict:
        return {
            "score": self.score,
            "risk_level": self.risk_level,
            "factors": [
                {
                    "factor": f.factor,
                    "value": f.raw_value,
                    "normalised": f.normalised,
                    "weight": f.weight,
                    "contribution": f.contribution,
                    "explanation": f.explanation,
                }
                for f in self.factors
            ],
        }


def explain_priority(
    severity: float,
    urgency: float,
    impact: float,
    confidence: float,
    feasibility: float,
    exposure: float = 0.5,
    weights: Optional[Dict[str, float]] = None,
) -> PriorityResult:
    """All inputs are 0..1. Returns a transparent weighted priority score.

    The score is a planning aid, NOT a measurement of environmental harm.
    """
    w = weights or DEFAULT_WEIGHTS
    raw = {
        "severity": severity,
        "urgency": urgency,
        "impact": impact,
        "exposure": exposure,
        "confidence": confidence,
        "feasibility": feasibility,
    }
    total_w = sum(w.values()) or 1.0
    factors: List[ScoreFactor] = []
    acc = 0.0
    for key, value in raw.items():
        weight = w.get(key, 0.0)
        contribution = round(value * weight / total_w * 100, 2)
        acc += contribution
        factors.append(
            ScoreFactor(
                factor=key,
                raw_value=round(value, 4),
                normalised=round(value, 4),
                weight=weight,
                contribution=contribution,
                explanation=f"{FACTOR_LABELS[key]}: {value:.2f} x weight {weight:.2f}",
            )
        )
    score = round(acc, 2)
    return PriorityResult(score=score, risk_level=risk_level_from_score(score), factors=factors)


def module_weights(module: str) -> Dict[str, float]:
    """Slightly tuned weights per module while keeping a shared scale."""
    w = dict(DEFAULT_WEIGHTS)
    if module == "methane":
        w["urgency"] = 0.25
        w["impact"] = 0.15
    elif module == "aqua":
        w["exposure"] = 0.15
        w["impact"] = 0.15
    elif module == "mine":
        w["feasibility"] = 0.15
        w["urgency"] = 0.15
    return w