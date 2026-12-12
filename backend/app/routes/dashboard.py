import os
from typing import Optional
from fastapi import APIRouter, HTTPException
from app.analysis.methane_anomaly import detect_methane_anomalies
from app.analysis.optimiser import allocate_interventions
from app.analysis.water_limits import evaluate_well
from app.data_access import load_interventions, load_meta, load_methane_series, load_sites, load_wells

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _pick(module: str, wanted: Optional[str]) -> str:
    """The chosen site for a module, or its first site. A site from another module is refused."""
    ids = [s.id for s in load_sites(module)]
    if not ids:
        raise HTTPException(status_code=404, detail=f"No {module} sites.")
    if wanted is None:
        return ids[0]
    if wanted not in ids:
        raise HTTPException(status_code=400, detail=f"'{wanted}' is not a {module} site.")
    return wanted


@router.get("/overview")
def get_overview(aquatrace: Optional[str] = None, methanemap: Optional[str] = None, mineregen: Optional[str] = None):
    aqua_site = _pick("aquatrace", aquatrace)
    methane_site = _pick("methanemap", methanemap)
    mine_site = _pick("mineregen", mineregen)
    aqua_meta = load_meta(aqua_site)
    wells = load_wells(aqua_site)
    exceeding = sum(
        1 for w in wells if evaluate_well(w["values"])[1] in ("ABOVE_ACCEPTABLE", "ABOVE_PERMISSIBLE")
    )

    methane_meta = load_meta(methane_site)
    methane_rows = load_methane_series(methane_site)
    methane_res = detect_methane_anomalies(methane_rows)

    mine_meta = load_meta(mine_site)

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
                "site": aqua_site,
                "name": aqua_meta.get("name"),
                "total_wells": len(wells),
                "exceeding_wells": exceeding,
                "unit": "wells",
                "evidence_class": aqua_meta.get("evidence_class", "SYNTHETIC"),
            },
            "methanemap": {
                "site": methane_site,
                "name": methane_meta.get("name"),
                "anomaly_count": methane_res["anomaly_count"],
                "valid_days": methane_res["valid_days"],
                "unit": "ppb (XCH4)",
                "evidence_class": methane_meta.get("evidence_class", "SYNTHETIC"),
            },
            "mineregen": {
                "site": mine_site,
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
