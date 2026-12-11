import os
from fastapi import APIRouter
from app.analysis.methane_anomaly import detect_methane_anomalies
from app.analysis.optimiser import allocate_interventions
from app.analysis.water_limits import evaluate_well
from app.data_access import load_interventions, load_meta, load_methane_series, load_wells

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/overview")
def get_overview():
    aqua_meta = load_meta("aqua-1")
    wells = load_wells("aqua-1")
    exceeding = sum(
        1 for w in wells if evaluate_well(w["values"])[1] in ("ABOVE_ACCEPTABLE", "ABOVE_PERMISSIBLE")
    )

    methane_meta = load_meta("methane-1")
    methane_rows = load_methane_series("methane-1")
    methane_res = detect_methane_anomalies(methane_rows)

    mine_meta = load_meta("mine-1")

    default_budget = int(os.getenv("DEFAULT_BUDGET_INR", "5000000"))
    interventions = load_interventions()
    opt_res = allocate_interventions(
        interventions,
        budget=default_budget,
        weights={"urgency": 0.25, "impact": 0.25, "confidence": 0.25, "feasibility": 0.25},
    )

    return {
        "modules": {
            "aquatrace": {
                "site": "aqua-1",
                "name": aqua_meta.get("name"),
                "total_wells": len(wells),
                "exceeding_wells": exceeding,
                "unit": "wells",
                "evidence_class": aqua_meta.get("evidence_class", "SYNTHETIC"),
            },
            "methanemap": {
                "site": "methane-1",
                "name": methane_meta.get("name"),
                "anomaly_count": methane_res["anomaly_count"],
                "valid_days": methane_res["valid_days"],
                "unit": "ppb (XCH4)",
                "evidence_class": methane_meta.get("evidence_class", "SYNTHETIC"),
            },
            "mineregen": {
                "site": "mine-1",
                "name": mine_meta.get("name"),
                "loss_ha": mine_meta["stats"]["loss_ha"],
                "gain_ha": mine_meta["stats"]["gain_ha"],
                "unit": "hectares",
                "evidence_class": mine_meta.get("evidence_class", "SYNTHETIC"),
            },
        },
        "top_interventions": opt_res["selected"][:3],
        "default_budget": default_budget,
        "evidence": {
            "class": "SYNTHETIC",
            "source": "Precomputed demo datasets",
            "limitations": "Module metrics are kept in their own units and never combined into a single pollution score.",
        },
    }
