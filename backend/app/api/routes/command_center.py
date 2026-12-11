"""Command Center endpoints."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.intelligence.hotspots import detect_hotspots
from app.modules.intelligence.scoring import explain_priority, normalise
from app.schemas.module import Hotspot
from app.services import command_center_service, risk_service

router = APIRouter()


@router.get("/overview")
def overview(db: Session = Depends(get_db)) -> Dict[str, Any]:
    return command_center_service.overview(db)


@router.get("/priority-ranking")
def priority_ranking(limit: int = Query(10, ge=1, le=50), db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    """Explainable cross-module priority score per site.

    Factors: severity (normalised risk), urgency (risk trend), impact
    (risk), exposure (0.5 placeholder - population exposure data is not
    integrated), confidence (evidence confidence), feasibility (average of
    proposed interventions, else a neutral default).
    """
    from app.models.intervention import Intervention

    rows = risk_service.latest_per_site(db)
    ranking = []
    for site, ra in rows:
        trend = risk_service.trend_for_site(db, site.id)
        delta = trend.get("delta") or 0.0
        urgency = float(normalise(delta, -20, 20)) * 0.6 + float(normalise(float(ra.score), 0, 100)) * 0.4
        feas_rows = (
            db.query(Intervention.feasibility)
            .filter(Intervention.site_id == site.id, Intervention.feasibility.isnot(None))
            .all()
        )
        feasibility = (
            float(sum(f[0] for f in feas_rows) / len(feas_rows)) if feas_rows else 0.6
        )
        confidence = float(ra.evidence_confidence) if ra.evidence_confidence is not None else 0.5
        result = explain_priority(
            severity=float(normalise(float(ra.score), 0, 100)),
            urgency=float(min(1.0, urgency)),
            impact=float(normalise(float(ra.score), 0, 100)),
            confidence=confidence,
            feasibility=feasibility,
            exposure=0.5,
        )
        ranking.append({
            "site_id": site.id, "site_name": site.name, "module": site.module,
            "region": site.region, "risk_level": ra.risk_level, "risk_score": float(ra.score),
            "priority_score": result.score, "priority_level": result.risk_level,
            "trend_delta": delta,
            "factors": [
                {"factor": f.factor, "value": f.raw_value, "weight": f.weight,
                 "contribution": f.contribution, "explanation": f.explanation}
                for f in result.factors
            ],
            "exposure_note": "Population/ecosystem exposure is a placeholder (0.5); no exposure dataset is integrated.",
        })
    ranking.sort(key=lambda r: r["priority_score"], reverse=True)
    return ranking[:limit]


@router.get("/hotspot-clusters")
def hotspot_clusters(
    eps_km: float = Query(60.0, gt=1, le=500),
    min_samples: int = Query(2, ge=2, le=10),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """DBSCAN clusters of elevated-risk sites across all modules."""
    points = [
        {
            "site_id": site.id, "name": site.name, "module": site.module,
            "latitude": float(site.latitude) if site.latitude is not None else None,
            "longitude": float(site.longitude) if site.longitude is not None else None,
            "score": float(ra.score),
        }
        for site, ra in risk_service.latest_per_site(db)
    ]
    return detect_hotspots(points, eps_km=eps_km, min_samples=min_samples)


@router.get("/hotspots", response_model=List[Hotspot])
def hotspots(
    module: Optional[str] = Query(None, pattern="^(methane|aqua|mine)$"),
    min_score: float = Query(60.0, ge=0, le=100),
    db: Session = Depends(get_db),
) -> List[Hotspot]:
    rows = risk_service.latest_per_site(db, module=module)
    out = []
    for site, ra in rows:
        if float(ra.score) >= min_score:
            out.append(Hotspot(
                site_id=site.id, site_name=site.name, module=site.module,
                latitude=float(site.latitude) if site.latitude is not None else None,
                longitude=float(site.longitude) if site.longitude is not None else None,
                risk_level=ra.risk_level, score=float(ra.score),
                reason=f"Latest model assessment score {float(ra.score):.1f}/100 ({ra.risk_level}).",
            ))
    out.sort(key=lambda h: h.score, reverse=True)
    return out