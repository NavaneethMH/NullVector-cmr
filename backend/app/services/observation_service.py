"""Observation query helpers."""

from typing import Dict, List

from sqlalchemy.orm import Session

from app.models.environmental_observation import EnvironmentalObservation


def latest_by_parameter(db: Session, site_id: int) -> Dict[str, Dict]:
    """Latest observation per parameter for a site."""
    rows = (
        db.query(EnvironmentalObservation)
        .filter(EnvironmentalObservation.site_id == site_id)
        .order_by(EnvironmentalObservation.observed_at.desc())
        .all()
    )
    latest: Dict[str, Dict] = {}
    for r in rows:
        if r.parameter not in latest:
            latest[r.parameter] = {
                "value": float(r.value),
                "unit": r.unit,
                "observed_at": r.observed_at,
                "source": r.source,
                "is_simulated": r.is_simulated,
            }
    return latest


def history(db: Session, site_id: int, parameter: str) -> List[Dict]:
    rows = (
        db.query(EnvironmentalObservation)
        .filter(
            EnvironmentalObservation.site_id == site_id,
            EnvironmentalObservation.parameter == parameter,
        )
        .order_by(EnvironmentalObservation.observed_at.asc())
        .all()
    )
    return [
        {"value": float(r.value), "unit": r.unit,
         "observed_at": r.observed_at.isoformat() if r.observed_at else None,
         "is_simulated": r.is_simulated}
        for r in rows
    ]