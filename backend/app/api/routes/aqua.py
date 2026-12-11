"""AquaTrace endpoints."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.groundwater_site import GroundwaterSite
from app.models.model_prediction import ModelPrediction
from app.models.monitored_site import MonitoredSite
from app.modules.aqua import ml
from app.schemas.module import AquaFeatures
from app.services import observation_service, risk_service

router = APIRouter()

PARAMS = ["pH", "TDS", "conductivity", "nitrate", "fluoride", "arsenic", "iron", "chloride"]


@router.get("/wells")
def list_wells(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(MonitoredSite, GroundwaterSite).join(GroundwaterSite, GroundwaterSite.id == MonitoredSite.id).all()
    latest = {s.id: ra for s, ra in risk_service.latest_per_site(db, module="aqua")}
    out = []
    for site, gw in rows:
        ra = latest.get(site.id)
        obs = observation_service.latest_by_parameter(db, site.id)
        out.append({
            "site_id": site.id, "name": site.name, "region": site.region,
            "latitude": float(site.latitude) if site.latitude is not None else None,
            "longitude": float(site.longitude) if site.longitude is not None else None,
            "well_name": gw.well_name, "aquifer_type": gw.aquifer_type,
            "depth_meters": float(gw.depth_meters) if gw.depth_meters else None,
            "risk_level": ra.risk_level if ra else None,
            "risk_score": float(ra.score) if ra else None,
            "confidence": float(ra.evidence_confidence) if ra and ra.evidence_confidence is not None else None,
            "latest_parameters": {k: v["value"] for k, v in obs.items() if k in PARAMS},
        })
    return out


@router.get("/model-metrics")
def model_metrics() -> Dict[str, Any]:
    return ml.model_card()


@router.post("/predict")
def predict(payload: AquaFeatures, db: Session = Depends(get_db)) -> Dict[str, Any]:
    values = payload.model_dump(exclude={"site_id"})
    result = ml.predict(values)
    site = db.get(MonitoredSite, payload.site_id)
    if site:
        db.add(ModelPrediction(
            site_id=site.id, module="aqua", model_name=result.model_name,
            model_version=result.model_version, prediction_type="contamination_risk",
            prediction_value=result.risk_score, confidence=result.confidence, inputs=values,
            notes="On-demand prediction from provided water-quality indicators.",
        ))
        risk_service.record_assessment(
            db, site.id, "aqua", result.risk_level, result.risk_score,
            {"factors": result.contributing, "exceeded_parameters": result.exceeded_parameters,
             "recommendations": result.recommendations,
             "note": "Model estimate; NOT laboratory-confirmed results."},
            result.confidence, result.model_version,
        )
        db.commit()
    return {
        "risk_score": result.risk_score, "risk_level": result.risk_level,
        "confidence": result.confidence, "confidence_basis": result.confidence_basis,
        "uncertainty": result.uncertainty,
        "contributing": result.contributing,
        "exceeded_parameters": result.exceeded_parameters,
        "recommendations": result.recommendations,
        "limitations": result.limitations,
        "model_name": result.model_name, "model_version": result.model_version,
        "note": "Model estimate from indicators; not laboratory-confirmed.",
    }


@router.get("/sites/{site_id}")
def site_detail(site_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    site = db.get(MonitoredSite, site_id)
    if not site or site.module != "aqua":
        raise HTTPException(status_code=404, detail="Groundwater site not found")
    gw = db.get(GroundwaterSite, site_id)
    history = risk_service.score_history(db, site_id, limit=10)
    param_history = {p: observation_service.history(db, site_id, p) for p in PARAMS}
    return {
        "site_id": site.id, "name": site.name, "region": site.region,
        "latitude": float(site.latitude) if site.latitude is not None else None,
        "longitude": float(site.longitude) if site.longitude is not None else None,
        "well": {"well_name": gw.well_name if gw else None,
                 "aquifer_type": gw.aquifer_type if gw else None,
                 "depth_meters": float(gw.depth_meters) if gw and gw.depth_meters else None},
        "parameter_history": param_history,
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
    if not site or site.module != "aqua":
        raise HTTPException(status_code=404, detail="Groundwater site not found")
    obs = observation_service.latest_by_parameter(db, site_id)
    values = {
        "ph": obs.get("pH", {}).get("value", 7.2),
        "tds": obs.get("TDS", {}).get("value", 500.0),
        "conductivity": obs.get("conductivity", {}).get("value", 800.0),
        "nitrate": obs.get("nitrate", {}).get("value", 10.0),
        "fluoride": obs.get("fluoride", {}).get("value", 0.5),
        "arsenic": obs.get("arsenic", {}).get("value", 0.005),
        "iron": obs.get("iron", {}).get("value", 0.2),
        "chloride": obs.get("chloride", {}).get("value", 60.0),
    }
    provided = [p for p in PARAMS if p in obs]
    assumed = [p for p in PARAMS if p not in obs]
    result = ml.predict(values, provided=provided)
    db.add(ModelPrediction(
        site_id=site.id, module="aqua", model_name=result.model_name,
        model_version=result.model_version, prediction_type="contamination_risk",
        prediction_value=result.risk_score, confidence=result.confidence, inputs=values,
        notes=f"Analyzed from stored observations ({len(obs)} parameters); assumed defaults: {assumed or 'none'}.",
    ))
    ra = risk_service.record_assessment(
        db, site.id, "aqua", result.risk_level, result.risk_score,
        {"factors": result.contributing, "exceeded_parameters": result.exceeded_parameters,
         "recommendations": result.recommendations, "inputs": values,
         "assumed_inputs": assumed, "uncertainty": result.uncertainty,
         "confidence_basis": result.confidence_basis,
         "note": "Model estimate; NOT laboratory-confirmed results."},
        result.confidence, result.model_version,
    )
    db.commit()
    return {
        "site_id": site.id, "assessment_id": ra.id, "risk_score": result.risk_score,
        "risk_level": result.risk_level, "confidence": result.confidence,
        "confidence_basis": result.confidence_basis, "uncertainty": result.uncertainty,
        "contributing": result.contributing, "exceeded_parameters": result.exceeded_parameters,
        "recommendations": result.recommendations, "limitations": result.limitations,
        "assumed_inputs": assumed,
        "model_version": result.model_version,
        "evidence_date": ra.assessed_at.isoformat() if ra.assessed_at else None,
        "note": "Model estimate; not laboratory-confirmed.",
    }


@router.get("/interpolation")
def interpolation(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Interpolated groundwater risk surface from latest assessments."""
    samples = []
    for site, ra in risk_service.latest_per_site(db, module="aqua"):
        if site.latitude is not None and site.longitude is not None:
            samples.append({
                "site_id": site.id, "name": site.name,
                "latitude": float(site.latitude), "longitude": float(site.longitude),
                "value": float(ra.score),
            })
    surface = ml.interpolate_surface(samples, resolution=24)
    return {"samples": samples, "surface": surface}