"""Command Center aggregation service."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.environmental_observation import EnvironmentalObservation
from app.models.intervention import Intervention
from app.models.monitored_site import MonitoredSite
from app.services import risk_service

MODULE_LABELS = {"methane": "MethaneMap", "aqua": "AquaTrace", "mine": "MineRegen"}


def overview(db: Session) -> Dict[str, Any]:
    total_sites = db.query(MonitoredSite).count()
    rows = risk_service.latest_per_site(db)

    distribution = {"low": 0, "medium": 0, "high": 0, "critical": 0, "unassessed": 0}
    module_stats: Dict[str, Dict[str, Any]] = {
        m: {"sites": 0, "scores": [], "critical": 0, "high": 0, "label": MODULE_LABELS[m]}
        for m in MODULE_LABELS
    }
    high_risk: List[Dict[str, Any]] = []
    for site, ra in rows:
        level = ra.risk_level
        distribution[level] = distribution.get(level, 0) + 1
        stats = module_stats.setdefault(
            site.module, {"sites": 0, "scores": [], "critical": 0, "high": 0, "label": site.module}
        )
        stats["sites"] += 1
        stats["scores"].append(float(ra.score))
        if level == "critical":
            stats["critical"] += 1
        elif level == "high":
            stats["high"] += 1
        if level in ("critical", "high"):
            high_risk.append({
                "site_id": site.id, "name": site.name, "module": site.module,
                "risk_level": level, "score": float(ra.score), "region": site.region,
                "latitude": float(site.latitude) if site.latitude is not None else None,
                "longitude": float(site.longitude) if site.longitude is not None else None,
                "assessed_at": ra.assessed_at.isoformat() if ra.assessed_at else None,
            })

    high_risk.sort(key=lambda r: r["score"], reverse=True)

    module_summary = {}
    all_scores: List[float] = []
    for m, s in module_stats.items():
        avg = round(sum(s["scores"]) / len(s["scores"]), 2) if s["scores"] else 0.0
        module_summary[m] = {
            "label": s["label"], "sites": s["sites"], "avg_risk": avg,
            "critical": s["critical"], "high": s["high"],
        }
        all_scores.extend(s["scores"])

    overall_index = round(sum(all_scores) / len(all_scores), 2) if all_scores else 0.0
    active_interventions = (
        db.query(Intervention).filter(Intervention.status == "proposed").count()
    )

    recent_events = (
        db.query(EnvironmentalObservation)
        .order_by(EnvironmentalObservation.observed_at.desc())
        .limit(8)
        .all()
    )
    site_map = {s.id: s.name for s in db.query(MonitoredSite).all()}

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_sites": total_sites,
        "overall_risk_index": overall_index,
        "risk_distribution": distribution,
        "module_summary": module_summary,
        "high_risk_locations": high_risk[:10],
        "active_recommendations": active_interventions,
        "recent_events": [
            {
                "site_id": e.site_id, "site_name": site_map.get(e.site_id, "Unknown"),
                "parameter": e.parameter, "value": float(e.value), "unit": e.unit,
                "observed_at": e.observed_at.isoformat() if e.observed_at else None,
                "is_simulated": e.is_simulated, "source": e.source,
            }
            for e in recent_events
        ],
        "data_note": (
            "All observations in demo mode are SYNTHETIC and labelled. "
            "Risk scores are model estimates, not measurements."
        ),
    }