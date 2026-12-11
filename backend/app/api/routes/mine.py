"""MineRegen endpoints."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.mining_site import MiningSite
from app.models.model_prediction import ModelPrediction
from app.models.monitored_site import MonitoredSite
from app.modules.mine import ml
from app.schemas.module import MineFeatures
from app.services import observation_service, risk_service

router = APIRouter()


class LandcoverRequest(BaseModel):
    nir: float = Field(..., ge=0, le=1)
    red: float = Field(..., ge=0, le=1)
    green: float = Field(0.1, ge=0, le=1)
    bare_fraction: float = Field(0.4, ge=0, le=1)
    disturbance_fraction: float = Field(0.3, ge=0, le=1)


@router.get("/mines")
def list_mines(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(MonitoredSite, MiningSite).join(MiningSite, MiningSite.id == MonitoredSite.id).all()
    latest = {s.id: ra for s, ra in risk_service.latest_per_site(db, module="mine")}
    out = []
    for site, mine in rows:
        ra = latest.get(site.id)
        obs = observation_service.latest_by_parameter(db, site.id)
        out.append({
            "site_id": site.id, "name": site.name, "region": site.region,
            "latitude": float(site.latitude) if site.latitude is not None else None,
            "longitude": float(site.longitude) if site.longitude is not None else None,
            "commodity": mine.commodity, "mining_type": mine.mining_type,
            "site_status": mine.site_status,
            "ndvi": obs.get("NDVI", {}).get("value"),
            "ndwi": obs.get("NDWI", {}).get("value"),
            "risk_level": ra.risk_level if ra else None,
            "priority_score": float(ra.score) if ra else None,
            "confidence": float(ra.evidence_confidence) if ra and ra.evidence_confidence is not None else None,
        })
    return out


@router.get("/model-metrics")
def model_metrics() -> Dict[str, Any]:
    return ml.model_card()


@router.post("/classify")
def classify(payload: LandcoverRequest) -> Dict[str, Any]:
    ndvi = ml.compute_ndvi(payload.nir, payload.red)
    ndwi = ml.compute_ndwi(payload.green, payload.nir)
    result = ml.classify_landcover(
        ndvi=ndvi, ndwi=ndwi, bare_fraction=payload.bare_fraction,
        disturbance_fraction=payload.disturbance_fraction, nir=payload.nir, red=payload.red,
    )
    return {
        "ndvi": ndvi, "ndwi": ndwi, **result,
        "note": "Spectral estimate only; does NOT prove ecological recovery.",
    }


@router.post("/assess")
def assess(payload: MineFeatures, db: Session = Depends(get_db)) -> Dict[str, Any]:
    result = ml.assess(
        ndvi_current=payload.ndvi_current, ndvi_prior=payload.ndvi_prior,
        bare_soil_fraction=payload.bare_soil_fraction, disturbance_fraction=payload.mining_disturbance_fraction,
        ndwi=payload.water_fraction - 0.2, slope_deg=payload.slope_deg,
        rainfall_mm=payload.rainfall_mm, years_since_closure=payload.years_since_closure,
    )
    site = db.get(MonitoredSite, payload.site_id)
    if site:
        db.add(ModelPrediction(
            site_id=site.id, module="mine", model_name=result.model_name,
            model_version=result.model_version, prediction_type="restoration_priority",
            prediction_value=result.priority_score, confidence=result.confidence,
            inputs=payload.model_dump(exclude={"site_id"}),
            notes="On-demand restoration priority assessment from provided spectral features.",
        ))
        risk_service.record_assessment(
            db, site.id, "mine", result.priority_level, result.priority_score,
            {"factors": result.factors, "vegetation_trend": result.vegetation_trend,
             "recommendations": result.recommendations,
             "note": "Spectral indicators only; does NOT prove ecological recovery."},
            result.confidence, result.model_version,
        )
        db.commit()
    return {
        "ndvi_current": result.ndvi_current, "ndvi_prior": result.ndvi_prior,
        "ndvi_delta": result.ndvi_delta, "vegetation_trend": result.vegetation_trend,
        "degradation_level": result.degradation_level, "priority_score": result.priority_score,
        "priority_level": result.priority_level, "priority_range": result.priority_range,
        "factors": result.factors, "recommendations": result.recommendations,
        "confidence": result.confidence, "confidence_basis": result.confidence_basis,
        "limitations": result.limitations,
        "model_version": result.model_version,
        "note": "Explainable priority index from spectral indicators - not a verified recovery status.",
    }


@router.get("/sites/{site_id}")
def site_detail(site_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    site = db.get(MonitoredSite, site_id)
    if not site or site.module != "mine":
        raise HTTPException(status_code=404, detail="Mining site not found")
    mine = db.get(MiningSite, site_id)
    history = risk_service.score_history(db, site_id, limit=10)
    return {
        "site_id": site.id, "name": site.name, "region": site.region,
        "latitude": float(site.latitude) if site.latitude is not None else None,
        "longitude": float(site.longitude) if site.longitude is not None else None,
        "mine": {"commodity": mine.commodity if mine else None,
                 "mining_type": mine.mining_type if mine else None,
                 "site_status": mine.site_status if mine else None},
        "ndvi_history": observation_service.history(db, site_id, "NDVI"),
        "ndwi_history": observation_service.history(db, site_id, "NDWI"),
        "bare_soil_history": observation_service.history(db, site_id, "bare_soil_fraction"),
        "risk_history": [
            {"score": float(h.score), "level": h.risk_level,
             "assessed_at": h.assessed_at.isoformat() if h.assessed_at else None,
             "model_version": h.model_version}
            for h in history
        ],
    }


@router.post("/sites/{site_id}/analyze")
def analyze(site_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    site = db.get(MonitoredSite, site_id)
    if not site or site.module != "mine":
        raise HTTPException(status_code=404, detail="Mining site not found")
    ndvi_hist = observation_service.history(db, site_id, "NDVI")
    obs = observation_service.latest_by_parameter(db, site_id)
    ndvi_current = ndvi_hist[-1]["value"] if ndvi_hist else 0.3
    ndvi_prior = ndvi_hist[0]["value"] if len(ndvi_hist) > 1 else None

    assumed: List[str] = []
    if not ndvi_hist:
        assumed.append("ndvi_current")
    if ndvi_prior is None:
        assumed.append("ndvi_prior")
    if "NDWI" not in obs:
        assumed.append("ndwi")
    if "bare_soil_fraction" not in obs:
        assumed.append("bare_soil_fraction")
    assumed.extend(["disturbance_fraction", "slope_deg", "rainfall_mm", "years_since_closure"])

    result = ml.assess(
        ndvi_current=ndvi_current, ndwi=obs.get("NDWI", {}).get("value", 0.0),
        bare_soil_fraction=obs.get("bare_soil_fraction", {}).get("value", 0.5),
        disturbance_fraction=0.3, ndvi_prior=ndvi_prior,
    )
    db.add(ModelPrediction(
        site_id=site.id, module="mine", model_name=result.model_name,
        model_version=result.model_version, prediction_type="restoration_priority",
        prediction_value=result.priority_score, confidence=result.confidence,
        inputs={"ndvi_current": ndvi_current, "ndvi_prior": ndvi_prior},
        notes=f"Analyzed from stored spectral history ({len(ndvi_hist)} NDVI samples); assumed inputs: {assumed}.",
    ))
    ra = risk_service.record_assessment(
        db, site.id, "mine", result.priority_level, result.priority_score,
        {"factors": result.factors, "vegetation_trend": result.vegetation_trend,
         "degradation_level": result.degradation_level,
         "recommendations": result.recommendations,
         "assumed_inputs": assumed, "priority_range": result.priority_range,
         "confidence_basis": result.confidence_basis,
         "note": "Spectral indicators only; does NOT prove ecological recovery."},
        result.confidence, result.model_version,
    )
    db.commit()
    return {
        "site_id": site.id, "assessment_id": ra.id, "priority_score": result.priority_score,
        "priority_level": result.priority_level, "priority_range": result.priority_range,
        "vegetation_trend": result.vegetation_trend,
        "ndvi_current": result.ndvi_current, "ndvi_delta": result.ndvi_delta,
        "factors": result.factors, "recommendations": result.recommendations,
        "confidence": result.confidence, "confidence_basis": result.confidence_basis,
        "limitations": result.limitations, "assumed_inputs": assumed,
        "model_version": result.model_version,
        "evidence_date": ra.assessed_at.isoformat() if ra.assessed_at else None,
    }