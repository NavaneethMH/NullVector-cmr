"""MethaneMap ML: landfill methane hotspot risk estimation.

IMPORTANT HONESTY NOTE
----------------------
Satellite methane instruments (Sentinel-5P/TROPOMI, NASA EMIT) cannot
reliably resolve individual landfill plumes at their native resolution.
This model therefore estimates *investigation priority risk* from
site characteristics and observed methane-related indicators; it does NOT
claim to measure landfill-level emissions.

The training dataset is SYNTHETIC and labelled as such. The model is a real
XGBoost classifier trained on that dataset; predictions are model estimates,
not measurements.
"""

import os
import threading
from dataclasses import dataclass
from typing import Dict, List, Optional

import numpy as np

MODEL_NAME = "xgboost"
MODEL_VERSION = "methane-hotspot-v1.0.0"

FEATURES: List[str] = [
    "methane_ppb",
    "wind_speed",
    "temperature_c",
    "dump_area_ha",
    "has_gas_collection",
    "cover_quality",
    "years_operational",
    "waste_volume_tons",
]

FEATURE_LABELS = {
    "methane_ppb": "Methane concentration indicator (ppb)",
    "wind_speed": "Wind speed (m/s)",
    "temperature_c": "Ambient temperature (C)",
    "dump_area_ha": "Landfill area (hectares)",
    "has_gas_collection": "Gas collection system present",
    "cover_quality": "Cover quality (0 poor .. 1 good)",
    "years_operational": "Years of operation",
    "waste_volume_tons": "Estimated waste volume (tonnes)",
}

_lock = threading.Lock()
_cache: Dict[str, object] = {}


@dataclass
class MethanePrediction:
    risk_score: float
    risk_level: str
    confidence: float
    top_factors: List[Dict[str, object]]
    recommendations: List[str]
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def _synthetic_training_frame(n: int = 700, seed: int = 42):
    """Generate physically plausible SYNTHETIC training data.

    The latent risk function encodes domain-informed assumptions (large,
    old, uncovered dumps without gas collection near high methane readings
    are higher risk). It is demo data, not real measurements.
    """
    import pandas as pd

    rng = np.random.default_rng(seed)
    methane_ppb = rng.lognormal(mean=6.2, sigma=0.35, size=n)  # ~ 400-1200 ppb
    wind_speed = np.clip(rng.normal(2.5, 1.2, n), 0.2, 9)
    temperature_c = np.clip(rng.normal(29, 5, n), 12, 45)
    dump_area_ha = np.clip(rng.lognormal(mean=2.2, sigma=0.8, size=n), 0.5, 120)
    has_gas_collection = rng.integers(0, 2, n)
    cover_quality = np.clip(rng.beta(2, 3, n), 0, 1)
    years_operational = np.clip(rng.normal(14, 7, n), 0, 40)
    waste_volume_tons = np.clip(rng.lognormal(mean=11.5, sigma=0.9, size=n), 1000, 2_000_000)

    # Latent risk (0..1): higher methane concentration, larger/older dump,
    # no gas collection and poor cover all increase risk; high wind disperses.
    latent = (
        0.30 * ((methane_ppb - 400) / 800).clip(0, 1)
        + 0.15 * (1 - np.clip(wind_speed / 9, 0, 1))
        + 0.12 * np.clip(dump_area_ha / 60, 0, 1)
        + 0.15 * (1 - has_gas_collection)
        + 0.12 * (1 - cover_quality)
        + 0.08 * np.clip(years_operational / 30, 0, 1)
        + 0.08 * np.clip((waste_volume_tons - 5000) / 500_000, 0, 1)
        + rng.normal(0, 0.06, n)
    ).clip(0, 1)

    return pd.DataFrame(
        {
            "methane_ppb": methane_ppb,
            "wind_speed": wind_speed,
            "temperature_c": temperature_c,
            "dump_area_ha": dump_area_ha,
            "has_gas_collection": has_gas_collection,
            "cover_quality": cover_quality,
            "years_operational": years_operational,
            "waste_volume_tons": waste_volume_tons,
            "risk_score": latent,
        }
    )


def train_model(seed: int = 42) -> Dict[str, object]:
    """Train the XGBoost regressor on the synthetic dataset. Returns metrics."""
    from sklearn.metrics import mean_absolute_error, r2_score
    from sklearn.model_selection import train_test_split
    from xgboost import XGBRegressor

    df = _synthetic_training_frame(seed=seed)
    X = df[FEATURES]
    y = df["risk_score"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=seed)

    model = XGBRegressor(
        n_estimators=140,
        max_depth=4,
        learning_rate=0.08,
        subsample=0.9,
        colsample_bytree=0.9,
        random_state=seed,
    )
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {
        "mae": round(float(mean_absolute_error(y_test, pred)), 4),
        "r2": round(float(r2_score(y_test, pred)), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "dataset": "synthetic-demo-methane-v1",
    }

    # Persist the trained model so the API reuses it across restarts.
    try:
        import joblib

        from app.core.config import PROJECT_ROOT

        out_dir = str(PROJECT_ROOT / "ml" / "saved_models")
        os.makedirs(out_dir, exist_ok=True)
        joblib.dump({"model": model, "metrics": metrics, "features": FEATURES},
                    os.path.join(out_dir, "methane_xgb.joblib"))
    except Exception as exc:  # pragma: no cover - persistence is best effort
        print(f"[methane] could not persist model: {exc}")

    _cache["model"] = model
    _cache["metrics"] = metrics
    return metrics


def get_model():
    """Load or lazily train the model."""
    with _lock:
        if "model" in _cache:
            return _cache["model"]
        try:
            import joblib

            from app.core.config import PROJECT_ROOT

            path = str(PROJECT_ROOT / "ml" / "saved_models" / "methane_xgb.joblib")
            if os.path.exists(path):
                bundle = joblib.load(path)
                _cache["model"] = bundle["model"]
                _cache["metrics"] = bundle.get("metrics", {})
                return _cache["model"]
        except Exception:
            pass
        train_model()
        return _cache["model"]


def predict(features: Dict[str, float]) -> MethanePrediction:
    """Estimate investigation-priority risk (NOT a measured emission rate)."""
    import pandas as pd

    model = get_model()
    row = pd.DataFrame([[float(features.get(f, 0.0)) for f in FEATURES]], columns=FEATURES)
    proba = float(np.clip(model.predict(row)[0], 0.0, 1.0))
    score = round(proba * 100, 2)
    if score >= 75:
        level = "critical"
    elif score >= 55:
        level = "high"
    elif score >= 30:
        level = "medium"
    else:
        level = "low"

    importances = getattr(model, "feature_importances_", np.ones(len(FEATURES)) / len(FEATURES))
    contribs = []
    for name, imp in zip(FEATURES, importances):
        value = float(features.get(name, 0.0))
        contribs.append(
            {
                "feature": name,
                "label": FEATURE_LABELS[name],
                "value": value,
                "importance": round(float(imp), 4),
            }
        )
    contribs.sort(key=lambda c: c["importance"], reverse=True)

    recommendations = []
    if features.get("has_gas_collection", 0) < 0.5:
        recommendations.append("Inspect and assess gas collection system installation.")
    if features.get("cover_quality", 1) < 0.6:
        recommendations.append("Assess landfill cover integrity and consider interim cover.")
    if score >= 55:
        recommendations.append("Prioritise field methane measurement (flux chamber / handheld survey).")
    recommendations.append("Schedule follow-up satellite observation and compare with historical records.")

    # Confidence is reduced when evidence inputs are sparse (zeros).
    provided = sum(1 for f in FEATURES if float(features.get(f, 0.0)) != 0.0)
    confidence = round(min(0.95, 0.45 + 0.07 * provided) * (0.75 + 0.25 * abs(proba - 0.5) * 2), 3)

    return MethanePrediction(
        risk_score=score,
        risk_level=level,
        confidence=confidence,
        top_factors=contribs[:5],
        recommendations=recommendations,
    )