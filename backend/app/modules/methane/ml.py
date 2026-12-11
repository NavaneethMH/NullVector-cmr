"""MethaneMap ML: landfill methane hotspot risk estimation.

Pipeline
--------
preprocessing -> stratified-free train/test split -> XGBoost regressor ->
holdout evaluation (MAE / RMSE / R² / baseline) -> persistence (joblib +
metadata) -> reproducible inference with TreeSHAP contributions.

HONESTY NOTE
------------
Satellite methane instruments (Sentinel-5P/TROPOMI, NASA EMIT) cannot
reliably resolve individual landfill plumes at their native resolution.
This model estimates *investigation-priority risk* from site
characteristics and methane-related indicators. It does NOT measure
emissions.

Training data is SYNTHETIC unless a curated CSV is placed in
``ml/datasets/methane_training.csv`` (provenance is recorded and exposed).
Predictions are model estimates, never measurements.
"""

import threading
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np

from app.modules.common.model_store import ModelBundle, load_model, save_model
from app.modules.common.training_data import load_or_generate

MODEL_NAME = "xgboost"
MODEL_VERSION = "methane-xgb-v1.2.0"
ARTIFACT_NAME = "methane_xgb"
DATASET_KEY = "methane_training"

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

LIMITATIONS: List[str] = [
    "Estimates investigation priority, not methane emission rates or tonnages.",
    "Trained on labelled synthetic demo data; performance on real landfills is unproven.",
    "Satellite methane sensors cannot attribute a plume to one landfill at native resolution.",
    "Confidence blends input completeness and score margin - it is a heuristic, not a calibrated probability.",
    "The error band uses holdout MAE and is not a calibrated prediction interval.",
    "Feature contributions are TreeSHAP values from a tree ensemble and describe model behaviour, not causation.",
]

CONFIDENCE_BASIS = (
    "Heuristic: 0.35 + 0.45 x input_completeness + 0.15 x score_margin, clipped to [0.05, 0.95]. "
    "It reflects evidence availability and decisiveness, not a calibrated probability of correctness."
)

_lock = threading.Lock()
_cache: Dict[str, object] = {}


@dataclass
class MethanePrediction:
    risk_score: float
    risk_level: str
    confidence: float
    top_factors: List[Dict[str, object]]
    recommendations: List[str]
    uncertainty: Dict[str, object] = field(default_factory=dict)
    confidence_basis: str = CONFIDENCE_BASIS
    limitations: List[str] = field(default_factory=lambda: list(LIMITATIONS))
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def _synthetic_training_frame(n: int = 700, seed: int = 42):
    """Generate physically plausible SYNTHETIC training data (labelled)."""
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


def load_training_frame() -> Tuple["object", Dict[str, object]]:
    """Load curated data if available, else the synthetic generator."""
    return load_or_generate(DATASET_KEY, _synthetic_training_frame)


def train_model(seed: int = 42) -> Dict[str, object]:
    """Fit, evaluate and persist the XGBoost regressor. Returns metrics."""
    from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
    from sklearn.model_selection import train_test_split
    from xgboost import XGBRegressor

    df, provenance = load_training_frame()
    missing = [f for f in FEATURES if f not in df.columns]
    if missing or "risk_score" not in df.columns:
        raise ValueError(
            f"Training data must contain features {FEATURES} and a 'risk_score' target; missing {missing or ['risk_score']}."
        )

    X = df[FEATURES].astype(float)
    y = df["risk_score"].astype(float).clip(0, 1)
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=seed)

    model = XGBRegressor(
        n_estimators=140,
        max_depth=4,
        learning_rate=0.08,
        subsample=0.9,
        colsample_bytree=0.9,
        random_state=seed,
        n_jobs=2,
    )
    model.fit(X_train, y_train)
    pred = np.clip(model.predict(X_test), 0, 1)
    baseline = np.full_like(y_test, float(y_train.mean()))
    metrics = {
        "mae": round(float(mean_absolute_error(y_test, pred)), 4),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, pred))), 4),
        "r2": round(float(r2_score(y_test, pred)), 4),
        "baseline_mae": round(float(mean_absolute_error(y_test, baseline)), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "dataset": provenance["dataset"],
    }

    save_model(
        ARTIFACT_NAME,
        model,
        {
            "model_name": MODEL_NAME,
            "version": MODEL_VERSION,
            "features": FEATURES,
            "target": "risk_score (latent 0..1)",
            "metrics": metrics,
            "training": {
                "dataset": DATASET_KEY,
                "provenance": provenance,
                "seed": seed,
                "test_size": 0.25,
                "algorithm": "XGBRegressor(n_estimators=140, max_depth=4, lr=0.08)",
            },
            "limitations": LIMITATIONS,
        },
    )

    _cache["bundle"] = ModelBundle(
        name=ARTIFACT_NAME, model=model,
        metadata={"metrics": metrics, "features": FEATURES, "version": MODEL_VERSION,
                  "training": {"provenance": provenance}},
    )
    return metrics


def get_bundle() -> ModelBundle:
    """Load the persisted model or train a fresh one (schema-checked)."""
    with _lock:
        cached = _cache.get("bundle")
        if isinstance(cached, ModelBundle):
            return cached
        bundle = load_model(ARTIFACT_NAME, expected_features=FEATURES)
        if bundle is None:
            train_model()
            bundle = _cache["bundle"]
            assert isinstance(bundle, ModelBundle)
            return bundle
        _cache["bundle"] = bundle
        return bundle


def get_model():
    return get_bundle().model


def get_metrics() -> Dict[str, object]:
    return get_bundle().metrics


def model_card() -> Dict[str, object]:
    bundle = get_bundle()
    training = bundle.metadata.get("training", {})
    return {
        "model": MODEL_NAME,
        "version": bundle.metadata.get("version", MODEL_VERSION),
        "metrics": bundle.metrics,
        "features": FEATURES,
        "feature_labels": FEATURE_LABELS,
        "training": training,
        "limitations": LIMITATIONS,
        "confidence_basis": CONFIDENCE_BASIS,
        "note": (
            "Trained on SYNTHETIC demo data." if training.get("provenance", {}).get("is_simulated")
            else "Trained on a curated dataset - see provenance."
        ) + " Metrics describe the training distribution, not real-world performance.",
    }


def _tree_shap(model, row) -> Optional[np.ndarray]:
    """Per-prediction SHAP values via XGBoost's built-in TreeSHAP."""
    try:
        import xgboost as xgb

        booster = model.get_booster()
        dm = xgb.DMatrix(row, feature_names=FEATURES)
        contribs = booster.predict(dm, pred_contribs=True)
        return np.asarray(contribs)[0, :-1]  # last column is the bias term
    except Exception:
        return None


def predict(features: Dict[str, float], provided: Optional[List[str]] = None) -> MethanePrediction:
    """Estimate investigation-priority risk (NOT a measured emission rate)."""
    import pandas as pd

    bundle = get_bundle()
    model = bundle.model
    values = {f: float(features.get(f, 0.0)) for f in FEATURES}
    row = pd.DataFrame([[values[f] for f in FEATURES]], columns=FEATURES)
    raw = float(np.clip(model.predict(row)[0], 0.0, 1.0))
    score = round(raw * 100, 2)

    if score >= 75:
        level = "critical"
    elif score >= 55:
        level = "high"
    elif score >= 30:
        level = "medium"
    else:
        level = "low"

    shap_values = _tree_shap(model, row)
    factors: List[Dict[str, object]] = []
    if shap_values is not None:
        for name, sv in zip(FEATURES, shap_values):
            factors.append({
                "feature": name, "label": FEATURE_LABELS[name], "value": values[name],
                "contribution": round(float(sv) * 100, 2),
                "direction": "increases risk" if sv > 0 else "decreases risk",
                "importance_type": "tree_shap_local",
            })
        factors.sort(key=lambda c: abs(float(c["contribution"])), reverse=True)
    else:  # fallback: global split importance (clearly labelled)
        importances = getattr(model, "feature_importances_", np.ones(len(FEATURES)) / len(FEATURES))
        for name, imp in zip(FEATURES, importances):
            factors.append({
                "feature": name, "label": FEATURE_LABELS[name], "value": values[name],
                "importance": round(float(imp), 4),
                "importance_type": "global_split_importance",
            })
        factors.sort(key=lambda c: float(c.get("importance", 0)), reverse=True)

    mae = float(bundle.metrics.get("mae", 0.1))
    band = round(mae * 100, 2)
    uncertainty = {
        "method": "holdout_mae_band",
        "band_score_points": band,
        "lower": round(max(0.0, score - band), 2),
        "upper": round(min(100.0, score + band), 2),
        "basis": "±1 x holdout MAE expressed in score points. Not a calibrated prediction interval.",
    }

    if provided is None:
        provided = [f for f, v in values.items() if v != 0.0]
    completeness = len(set(provided)) / len(FEATURES)
    margin = abs(score - 50) / 50
    confidence = round(float(np.clip(0.35 + 0.45 * completeness + 0.15 * margin, 0.05, 0.95)), 3)

    recommendations = []
    if values["has_gas_collection"] < 0.5:
        recommendations.append("Inspect and assess gas collection system installation.")
    if values["cover_quality"] < 0.6:
        recommendations.append("Assess landfill cover integrity and consider interim cover.")
    if score >= 55:
        recommendations.append("Prioritise field methane measurement (flux chamber / handheld survey).")
    recommendations.append("Schedule follow-up satellite observation and compare with historical records.")

    return MethanePrediction(
        risk_score=score,
        risk_level=level,
        confidence=confidence,
        top_factors=factors[:5],
        recommendations=recommendations,
        uncertainty=uncertainty,
    )