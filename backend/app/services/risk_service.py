"""Risk assessment persistence and query helpers."""

from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.monitored_site import MonitoredSite
from app.models.risk_assessment import RiskAssessment


def record_assessment(
    db: Session,
    site_id: int,
    module: str,
    risk_level: str,
    score: float,
    factors: Optional[dict] = None,
    evidence_confidence: Optional[float] = None,
    model_version: Optional[str] = None,
) -> RiskAssessment:
    ra = RiskAssessment(
        site_id=site_id,
        module=module,
        risk_level=risk_level,
        score=score,
        factors=factors,
        evidence_confidence=evidence_confidence,
        model_version=model_version,
        assessed_at=datetime.now(timezone.utc),
    )
    db.add(ra)
    db.flush()
    return ra


def latest_per_site(db: Session, module: Optional[str] = None) -> List[Tuple[MonitoredSite, RiskAssessment]]:
    """Return the most recent risk assessment for every site."""
    subq = db.query(func.max(RiskAssessment.id).label("max_id")).group_by(RiskAssessment.site_id)
    if module:
        subq = subq.filter(RiskAssessment.module == module)
    subq = subq.subquery()
    rows = (
        db.query(MonitoredSite, RiskAssessment)
        .join(RiskAssessment, RiskAssessment.site_id == MonitoredSite.id)
        .join(subq, RiskAssessment.id == subq.c.max_id)
        .all()
    )
    return [(s, ra) for s, ra in rows]


def score_history(db: Session, site_id: int, limit: int = 12) -> List[RiskAssessment]:
    return (
        db.query(RiskAssessment)
        .filter(RiskAssessment.site_id == site_id)
        .order_by(RiskAssessment.assessed_at.desc())
        .limit(limit)
        .all()
    )


def trend_for_site(db: Session, site_id: int) -> Dict[str, Optional[float]]:
    history = score_history(db, site_id, limit=2)
    if len(history) < 2:
        return {"latest": float(history[0].score) if history else None, "delta": None}
    latest, prior = float(history[0].score), float(history[1].score)
    return {"latest": latest, "delta": round(latest - prior, 2)}