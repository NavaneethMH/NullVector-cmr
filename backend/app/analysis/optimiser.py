from itertools import combinations
from typing import Any, Dict, List


def normalise_weights(weights: Dict[str, float]) -> Dict[str, float]:
    keys = ["urgency", "impact", "confidence", "feasibility"]
    total = sum(max(0.0, float(weights.get(k, 0.0))) for k in keys)
    if total <= 0.0:
        raise ValueError("At least one weight must be greater than zero.")
    return {k: round(max(0.0, float(weights.get(k, 0.0))) / total, 4) for k in keys}


def score_intervention(item: Dict[str, Any], norm_w: Dict[str, float]) -> float:
    def norm(r: float) -> float:
        return (float(r) - 1.0) / 4.0

    s = (
        norm_w["urgency"] * norm(item["urgency"])
        + norm_w["impact"] * norm(item["impact"])
        + norm_w["confidence"] * norm(item["confidence"])
        + norm_w["feasibility"] * norm(item["feasibility"])
    )
    return round(s, 3)


def _reason_selected(item: Dict[str, Any], norm_w: Dict[str, float]) -> str:
    contributions = {
        "urgency": norm_w["urgency"] * ((item["urgency"] - 1) / 4),
        "impact": norm_w["impact"] * ((item["impact"] - 1) / 4),
        "confidence": norm_w["confidence"] * ((item["confidence"] - 1) / 4),
        "feasibility": norm_w["feasibility"] * ((item["feasibility"] - 1) / 4),
    }
    top_factor = max(contributions, key=lambda k: contributions[k])
    return f"Selected for strong {top_factor} within budget."


def _reason_unselected(item: Dict[str, Any], remaining_budget: int) -> str:
    if item["cost_inr"] > remaining_budget:
        return "Did not fit in the remaining budget."
    return "Lower priority score than selected alternatives."


def allocate_interventions(
    items: List[Dict[str, Any]],
    budget: int,
    weights: Dict[str, float],
) -> Dict[str, Any]:
    if budget < 0:
        raise ValueError("Budget cannot be negative.")

    norm_w = normalise_weights(weights)
    scored = []
    for it in items:
        copy_it = dict(it)
        copy_it["score"] = score_intervention(copy_it, norm_w)
        scored.append(copy_it)

    best_group: List[Dict[str, Any]] = []
    best_total_score = -1.0

    for size in range(len(scored) + 1):
        for group in combinations(scored, size):
            cost = sum(i["cost_inr"] for i in group)
            if cost <= budget:
                total_score = sum(i["score"] for i in group)
                if total_score > best_total_score:
                    best_total_score = total_score
                    best_group = list(group)

    selected_ids = {i["id"] for i in best_group}
    total_cost = sum(i["cost_inr"] for i in best_group)
    remaining_budget = budget - total_cost

    selected = []
    not_selected = []
    for it in sorted(scored, key=lambda x: x["score"], reverse=True):
        if it["id"] in selected_ids:
            it["reason"] = _reason_selected(it, norm_w)
            selected.append(it)
        else:
            it["reason"] = _reason_unselected(it, remaining_budget)
            not_selected.append(it)

    message = None
    if not selected:
        message = "No intervention fits this budget."

    module_breakdown: Dict[str, Dict[str, Any]] = {}
    for it in selected:
        m = it["module"]
        if m not in module_breakdown:
            module_breakdown[m] = {"count": 0, "cost_inr": 0}
        module_breakdown[m]["count"] += 1
        module_breakdown[m]["cost_inr"] += it["cost_inr"]

    utilisation_pct = round((total_cost / budget) * 100, 1) if budget > 0 else 0.0

    return {
        "budget": budget,
        "total_cost": total_cost,
        "remaining_budget": remaining_budget,
        "utilisation_pct": utilisation_pct,
        "total_score": round(sum(i["score"] for i in selected), 3),
        "normalised_weights": norm_w,
        "module_breakdown": module_breakdown,
        "selected": selected,
        "not_selected": not_selected,
        "message": message,
    }
