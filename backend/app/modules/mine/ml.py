"""MineRegen ML: land degradation analysis and restoration prioritisation.

HONESTY NOTE
------------
Spectral indices (NDVI, NDWI, bare-soil fraction) indicate vegetation and
moisture conditions; they do NOT by themselves prove ecological recovery.
The land-cover classifier is trained on SYNTHETIC spectral demo data and its
outputs are labelled as spectral estimates. The restoration priority score is
an explainable weighted planning index, not a measured outcome.
"""

import threading
from dataclasses import dataclass
from typing import Dict, List, Optional

import numpy as np

MODEL_NAME = "random-forest-landcover"
MODEL_VERSION = "mine-regen-v1.0.0"

CLASSES = ["vegetation", "bare_soil", "mining_disturbance", "water", "rehabilitated"]
KEEP_CLASSES = ["vegetation", "bare_soil", "mining_disturbance", "water"]

_lock = threading.Lock()
_cache: Dict[str, object] = {}


@dataclass
class MineAssessment:
    ndvi_current: float
    ndvi_prior: Optional[float]
    ndvi_delta: Optional[float]
    ndwi: float
    bare_soil_fraction: float
    disturbance_fraction: float
    vegetation_trend: str
    degradation_level: str
    priority_score: float
    priority_level: str
    factors: List[Dict[str, object]]
    recommendations: List[str]
    confidence: float
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def compute_ndvi(nir: float, red: float) -> float:
    denom = nir + red
    return 0.0 if denom == 0 else round((nir - red) / denom, 4)


def compute_ndwi(green: float, nir: float) -> float:
    denom = green + nir
    return 0.0 if denom == 0 else round((green - nir) / denom, 4)


def _synthetic_spectral_frame(n: int = 900, seed: int = 11):
    import pandas as pd

    rng = np.random.default_rng(seed)
    ndvi = np.clip(rng.beta(2, 2.5, n), 0, 1)
    ndwi = np.clip(rng.normal(0, 0.2, n), -1, 1)
    bare = np.clip(rng.beta(2, 3, n), 0, 1)
    disturbance = np.clip(rng.beta(1.5, 4, n), 0, 1)
    nir = np.clip(rng.normal(0.3, 0.1, n), 0.01, 0.9)
    red = np.clip(nir * (1 - ndvi) / (1 + ndvi + 1e-6), 0.01, 0.9)

    labels = []
    for v, w, b, d in zip(ndvi, ndwi, bare, disturbance):
        if w > 0.25:
            labels.append("water")
        elif d > 0.55:
            labels.append("mining_disturbance")
        elif b > 0.5:
            labels.append("bare_soil")
        elif v > 0.6 and b < 0.2 and d < 0.2:
            labels.append("rehabilitated")
        else:
            labels.append("vegetation")

    return pd.DataFrame(
        {"ndvi": ndvi, "ndwi": ndwi, "bare_fraction": bare,
         "disturbance_fraction": disturbance, "nir": nir, "red": red, "label": labels}
    )


def train_classifier(seed: int = 11) -> Dict[str, object]:
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import accuracy_score, f1_score
    from sklearn.model_selection import train_test_split

    df = _synthetic_spectral_frame(seed=seed)
    feats = ["ndvi", "ndwi", "bare_fraction", "disturbance_fraction", "nir", "red"]
    X_train, X_test, y_train, y_test = train_test_split(
        df[feats], df["label"], test_size=0.25, random_state=seed, stratify=df["label"]
    )
    model = RandomForestClassifier(n_estimators=160, max_depth=6, random_state=seed, n_jobs=-1)
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "f1_macro": round(float(f1_score(y_test, pred, average="macro")), 4),
        "classes": list(model.classes_),
        "dataset": "synthetic-demo-mine-spectral-v1",
    }
    _cache["model"] = model
    _cache["metrics"] = metrics
    return metrics


def get_model():
    with _lock:
        if "model" not in _cache:
            train_classifier()
        return _cache["model"]


def classify_landcover(ndvi: float, ndwi: float, bare_fraction: float,
                       disturbance_fraction: float, nir: float, red: float) -> Dict[str, object]:
    import pandas as pd

    model = get_model()
    row = pd.DataFrame([{
        "ndvi": ndvi, "ndwi": ndwi, "bare_fraction": bare_fraction,
        "disturbance_fraction": disturbance_fraction, "nir": nir, "red": red,
    }])
    proba = model.predict_proba(row)[0]
    idx = int(np.argmax(proba))
    return {
        "class": str(model.classes_[idx]),
        "confidence": round(float(proba[idx]), 3),
        "probabilities": {str(c): round(float(p), 3) for c, p in zip(model.classes_, proba)},
    }


def assess(
    ndvi_current: float,
    ndwi: float = 0.0,
    bare_soil_fraction: float = 0.5,
    disturbance_fraction: float = 0.3,
    ndvi_prior: Optional[float] = None,
    slope_deg: float = 10.0,
    rainfall_mm: float = 800.0,
    years_since_closure: float = 3.0,
) -> MineAssessment:
    """Explainable restoration priority assessment (0..100)."""
    ndvi_delta = None if ndvi_prior is None else round(ndvi_current - ndvi_prior, 4)

    # Degradation severity: low vegetation + high bare soil + high disturbance
    severity = float(np.clip(
        0.45 * (1 - ndvi_current) + 0.3 * bare_soil_fraction + 0.25 * disturbance_fraction, 0, 1
    ))
    # Environmental sensitivity: steeper slopes + higher rainfall -> more erosion sensitivity
    sensitivity = float(np.clip(0.5 * slope_deg / 30 + 0.5 * rainfall_mm / 1500, 0, 1))
    # Restoration feasibility: lower slope, more rainfall, more time since closure -> easier
    feasibility = float(np.clip(
        0.4 * (1 - slope_deg / 45) + 0.3 * (rainfall_mm / 1500) + 0.3 * min(years_since_closure / 10, 1), 0, 1
    ))
    # Expected benefit: severity x sensitivity (worst and most sensitive first)
    benefit = float(np.clip(0.65 * severity + 0.35 * sensitivity, 0, 1))
    # Evidence confidence: vegetation + disturbance fractions come from spectral data
    confidence = float(np.clip(0.55 + 0.25 * (1 - abs(ndvi_current - 0.5)) + (0.1 if ndvi_delta is not None else 0), 0, 0.92))

    weights = {"severity": 0.30, "sensitivity": 0.15, "benefit": 0.25, "feasibility": 0.15, "confidence": 0.15}
    parts = {"severity": severity, "sensitivity": sensitivity, "benefit": benefit,
             "feasibility": feasibility, "confidence": confidence}
    priorities = {
        "severity": "Degradation severity (spectral)",
        "sensitivity": "Environmental sensitivity (slope, rainfall)",
        "benefit": "Expected restoration benefit",
        "feasibility": "Restoration feasibility",
        "confidence": "Evidence confidence",
    }
    score = round(sum(parts[k] * weights[k] for k in parts) * 100, 2)
    factors = [
        {
            "factor": k,
            "value": round(parts[k], 4),
            "weight": weights[k],
            "contribution": round(parts[k] * weights[k] * 100, 2),
            "explanation": priorities[k],
        }
        for k in parts
    ]

    if score >= 70:
        level = "critical"
    elif score >= 50:
        level = "high"
    elif score >= 30:
        level = "medium"
    else:
        level = "low"

    if ndvi_delta is None:
        trend = "unknown"
    elif ndvi_delta > 0.05:
        trend = "improving"
    elif ndvi_delta < -0.05:
        trend = "degrading"
    else:
        trend = "stable"

    degradation = "severe" if severity > 0.7 else "moderate" if severity > 0.4 else "mild"

    recs = []
    if severity > 0.5:
        recs.append("Native vegetation restoration assessment (species suited to local soil and climate).")
        recs.append("Soil rehabilitation and erosion control on exposed slopes.")
    if ndwi < 0.0:
        recs.append("Water management assessment for runoff and moisture retention.")
    recs.append("Biodiversity monitoring baseline before interventions.")
    recs.append("Follow-up satellite observation (Sentinel-2) in 3-6 months to verify change.")

    return MineAssessment(
        ndvi_current=round(ndvi_current, 4),
        ndvi_prior=ndvi_prior,
        ndvi_delta=ndvi_delta,
        ndwi=round(ndwi, 4),
        bare_soil_fraction=round(bare_soil_fraction, 4),
        disturbance_fraction=round(disturbance_fraction, 4),
        vegetation_trend=trend,
        degradation_level=degradation,
        priority_score=score,
        priority_level=level,
        factors=factors,
        recommendations=recs,
        confidence=round(confidence, 3),
    )