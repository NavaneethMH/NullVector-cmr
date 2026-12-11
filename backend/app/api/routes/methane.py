"""MethaneMap endpoints."""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.landfill_site import LandfillSite
from app.models.model_prediction import ModelPrediction
from app.models.monitored_site import MonitoredSite
from app.modules.methane import ml
from app.schemas.module import MethaneFeatures
from app.services import observation_service, risk_service

router = APIRouter()


@router.get("/landfills")
def list_landfills(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(MonitoredSite, LandfillSite).join(LandfillSite, LandfillSite.id == MonitoredSite.id).all()
    latest = {s.id: ra for s, ra in risk_service.latest_per_site(db, module="methane")}
    out = []
    for site, landfill in rows:
        ra = latest.get(site.id)
        out.append({
            "site_id": site.id, "name": site.name, "region": site.region,
            "latitude": float(site.latitude) if site.latitude is not None else None,
            "longitude": float(site.longitude) if site.longitude is not None else None,
            "operator": landfill.operator, "area_hectares": float(landfill.area_hectares) if landfill.area_hectares else None,
            "has_gas_collection": landfill.has_gas_collection, "cover_type": landfill.cover_type,
            "risk_level": ra.risk_level if ra else None,
            "risk_score": float(ra.score) if ra else None,
            "confidence": float(ra.evidence_confidence) if ra and ra.evidence_confidence is not None else None,
            "assessed_at": ra.assessed_at.isoformat() if ra and ra.assessed_at else None,
        })
    return out


@router.get("/model-metrics")
def model_metrics() -> Dict[str, Any]:
    metrics = ml._cache.get("metrics")
    if not metrics:
        metrics = ml.train_model()
    return {
        "model": ml.MODEL_NAME, "version": ml.MODEL_VERSION, "metrics": metrics,
        "note": "Trained on a SYNTHETIC demo dataset. Metrics describe demo performance only.",
    }


@router.post("/predict")
def predict(payload: MethaneFeatures, db: Session = Depends(get_db)) -> Dict[str, Any]:
    features = payload.model_dump(exclude={"site_id"})
    features["has_gas_collection"] = 1.0 if features.get("has_gas_collection") else 0.0
    result = ml.predict(features)
    site = db.get(MonitoredSite, payload.site_id)
    if site:
        db.add(ModelPrediction(
            site_id=site.id, module="methane", model_name=result.model_name,
            model_version=result.model_version, prediction_type="risk_probability",
            prediction_value=result.risk_score, confidence=result.confidence,
            inputs=features, notes="On-demand prediction from provided features.",
        ))
        risk_service.record_assessment(
            db, site.id, "methane", result.risk_level, result.risk_score,
            {"factors": result.top_factors, "recommendations": result.recommendations,
             "note": "Model estimate; not a measured emission rate."},
            result.confidence, result.model_version,
        )
        db.commit()
    return {
        "risk_score": result.risk_score, "risk_level": result.risk_level,
        "confidence": result.confidence, "top_factors": result.top_factors,
        "recommendations": result.recommendations, "model_name": result.model_name,
        "model_version": result.model_version,
        "note": "Estimated investigation-priority risk, not a measured emission rate.",
    }


@router.get("/sites/{site_id}")
def site_detail(site_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    site = db.get(MonitoredSite, site_id)
    if not site or site.module != "methane":
        raise HTTPException(status_code=404, detail="Methane site not found")
    landfill = db.get(LandfillSite, site_id)
    history = risk_service.score_history(db, site_id, limit=10)
    return {
        "site_id": site.id, "name": site.name, "region": site.region,
        "latitude": float(site.latitude) if site.latitude is not None else None,
        "longitude": float(site.longitude) if site.longitude is not None else None,
        "landfill": {
            "operator": landfill.operator if landfill else None,
            "area_hectares": float(landfill.area_hectares) if landfill and landfill.area_hectares else None,
            "has_gas_collection": landfill.has_gas_collection if landfill else None,
            "cover_type": landfill.cover_type if landfill else None,
        },
        "latest_observations": {
            k: {**v, "observed_at": v["observed_at"].isoformat() if v["observed_at"] else None}
            for k, v in observation_service.latest_by_parameter(db, site_id).items()
        },
        "ch4_history": observation_service.history(db, site_id, "CH4"),
        "risk_history": [
            {"score": float(h.score), "level": h.risk_level,
             "assessed_at": h.assessed_at.isoformat() if h.assessed_at else None,
             "model_version": h.model_version}
            for h in history
        ],
    }


@router.post("/sites/{site_id}/analyze")
def analyze(site_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    """Run the methane model using stored observations and site characteristics.

    Every model input is reported with its provenance: values read from the
    database are marked ``stored``; defaults are explicitly marked
    ``assumed_default`` so nothing is silently invented.
    """
    site = db.get(MonitoredSite, site_id)
    landfill = db.get(LandfillSite, site_id)
    if not site or site.module != "methane":
        raise HTTPException(status_code=404, detail="Methane site not found")
    obs = observation_service.latest_by_parameter(db, site_id)

    inputs_used: Dict[str, Dict[str, Any]] = {}

    def pick(feature: str, value: Optional[float], source: str, fallback: float) -> float:
        if value is not None:
            inputs_used[feature] = {"value": float(value), "source": source}
            return float(value)
        inputs_used[feature] = {
            "value": fallback,
            "source": "assumed_default",
            "note": "No stored value available; a neutral default was used.",
        }
        return fallback

    ch4_obs = obs.get("CH4")
    wind_obs = obs.get("wind_speed")
    temp_obs = obs.get("temperature_c")
    features = {
        "methane_ppb": pick("methane_ppb", ch4_obs["value"] if ch4_obs else None,
                            "stored_observation:CH4", 500.0),
        "wind_speed": pick("wind_speed", wind_obs["value"] if wind_obs else None,
                           "stored_observation:wind_speed", 2.5),
        "temperature_c": pick("temperature_c", temp_obs["value"] if temp_obs else None,
                              "stored_observation:temperature_c", 30.0),
        "dump_area_ha": pick("dump_area_ha", float(landfill.area_hectares) if landfill and landfill.area_hectares else None,
                             "landfill_sites.area_hectares", 10.0),
        "has_gas_collection": pick("has_gas_collection",
                                   1.0 if landfill.has_gas_collection else 0.0 if landfill else None,
                                   "landfill_sites.has_gas_collection", 0.0),
        "cover_quality": pick("cover_quality",
                              0.7 if landfill and landfill.cover_type and landfill.cover_type != "minimal"
                              else 0.3 if landfill else None,
                              "landfill_sites.cover_type (derived)", 0.5),
        "years_operational": pick("years_operational",
                                  float(landfill.years_operational) if landfill and landfill.years_operational else None,
                                  "landfill_sites.years_operational", 12.0),
        "waste_volume_tons": pick("waste_volume_tons",
                                  float(landfill.waste_volume_tons) if landfill and landfill.waste_volume_tons else None,
                                  "landfill_sites.waste_volume_tons", 250_000.0),
    }
    provided = [k for k, v in inputs_used.items() if v["source"] != "assumed_default"]
    result = ml.predict(features, provided=provided)
    assumed = [k for k, v in inputs_used.items() if v["source"] == "assumed_default"]

    db.add(ModelPrediction(
        site_id=site.id, module="methane", model_name=result.model_name,
        model_version=result.model_version, prediction_type="risk_estimate",
        prediction_value=result.risk_score, confidence=result.confidence,
        inputs={"features": features, "provenance": inputs_used},
        notes=f"Analyzed from stored observations ({len(obs)} parameters); assumed inputs: {assumed or 'none'}.",
    ))
    ra = risk_service.record_assessment(
        db, site.id, "methane", result.risk_level, result.risk_score,
        {"factors": result.top_factors, "recommendations": result.recommendations,
         "inputs": features, "input_provenance": inputs_used,
         "uncertainty": result.uncertainty, "confidence_basis": result.confidence_basis,
         "note": "Model estimate; not a measured emission rate."},
        result.confidence, result.model_version,
    )
    db.commit()
    return {
        "site_id": site.id, "assessment_id": ra.id,
        "risk_score": result.risk_score, "risk_level": result.risk_level,
        "confidence": result.confidence, "confidence_basis": result.confidence_basis,
        "uncertainty": result.uncertainty,
        "top_factors": result.top_factors,
        "recommendations": result.recommendations,
        "inputs_used": inputs_used, "assumed_inputs": assumed,
        "limitations": result.limitations,
        "model_version": result.model_version,
        "evidence_date": ra.assessed_at.isoformat() if ra.assessed_at else None,
        "note": "Model estimate from stored indicators; not a measured emission rate.",
    }