"""AquaTrace ML: groundwater contamination risk + spatial interpolation.

Pipeline
--------
preprocessing -> train/test split -> RandomForest regressor -> holdout
evaluation (MAE / RMSE / R² / baseline) -> persistence (joblib + metadata)
-> reproducible inference with per-tree uncertainty and indicator
attribution -> ordinary kriging (PyKrige) or IDW for spatial surfaces.

HONESTY NOTE
------------
Predictions are model estimates from water-quality indicators. They are
never presented as laboratory-confirmed results. Training data is SYNTHETIC
unless a curated CSV is placed in ``ml/datasets/aqua_training.csv``; the
provenance is recorded and exposed by the API. The model itself is a real
RandomForest trained on whatever data is loaded.
"""

import threading
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np

from app.modules.common.model_store import ModelBundle, load_model, save_model
from app.modules.common.training_data import load_or_generate

MODEL_NAME = "random-forest"
MODEL_VERSION = "aqua-risk-v1.2.0"
ARTIFACT_NAME = "aqua_rf"
DATASET_KEY = "aqua_training"

FEATURES: List[str] = ["ph", "tds", "conductivity", "nitrate", "fluoride", "arsenic", "iron", "chloride"]

FEATURE_LABELS = {
    "ph": "pH",
    "tds": "Total dissolved solids (mg/L)",
    "conductivity": "Electrical conductivity (uS/cm)",
    "nitrate": "Nitrate (mg/L)",
    "fluoride": "Fluoride (mg/L)",
    "arsenic": "Arsenic (mg/L)",
    "iron": "Iron (mg/L)",
    "chloride": "Chloride (mg/L)",
}

# Indicative BIS 10500 drinking-water limits (domain assumption, demo use).
LIMITS = {
    "ph": (6.5, 8.5),
    "tds": (None, 500),
    "conductivity": (None, 750),
    "nitrate": (None, 45),
    "fluoride": (None, 1.0),
    "arsenic": (None, 0.01),
    "iron": (None, 0.3),
    "chloride": (None, 250),
}

LIMITATIONS: List[str] = [
    "Model estimate from water-quality indicators - NOT laboratory-confirmed results.",
    "Trained on labelled synthetic demo data; performance on real groundwater is unproven.",
    "Indicative limits are BIS-10500-inspired assumptions for demonstration, not regulatory advice.",
    "Confidence combines ensemble spread and input completeness - it is a heuristic, not a calibrated probability.",
    "The ensemble interval describes model spread, not the true concentration uncertainty.",
    "Interpolated surfaces depend on sampling density; sparse areas are unreliable.",
]

CONFIDENCE_BASIS = (
    "Heuristic: 0.4 + 0.4 x ensemble_agreement + 0.2 x input_completeness, clipped to [0.05, 0.95]. "
    "ensemble_agreement = 1 - min(1, 1.96 x tree_std / 0.5). Not a calibrated probability."
)

_lock = threading.Lock()
_cache: Dict[str, object] = {}


@dataclass
class AquaPrediction:
    risk_score: float
    risk_level: str
    confidence: float
    contributing: List[Dict[str, object]]
    exceeded_parameters: List[str]
    recommendations: List[str]
    uncertainty: Dict[str, object] = field(default_factory=dict)
    confidence_basis: str = CONFIDENCE_BASIS
    limitations: List[str] = field(default_factory=lambda: list(LIMITATIONS))
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def _synthetic_training_frame(n: int = 800, seed: int = 7):
    """Generate domain-informed SYNTHETIC training data (clearly labelled)."""
    import pandas as pd

    rng = np.random.default_rng(seed)
    ph = np.clip(rng.normal(7.2, 0.8, n), 4.5, 10)
    tds = np.clip(rng.lognormal(6.2, 0.6, n), 50, 5000)
    conductivity = np.clip(tds * rng.uniform(1.1, 2.0, n), 50, 8000)
    nitrate = np.clip(rng.lognormal(2.4, 0.8, n), 0, 300)
    fluoride = np.clip(rng.lognormal(-0.3, 0.8, n), 0, 8)
    arsenic = np.clip(rng.lognormal(-5.0, 1.0, n), 0, 0.3)
    iron = np.clip(rng.lognormal(-1.4, 0.9, n), 0, 8)
    chloride = np.clip(rng.lognormal(4.2, 0.8, n), 2, 2500)

    # Latent hazard: exceedances of indicative limits contribute most.
    latent = (
        0.20 * np.clip(nitrate / 45, 0, 2) / 2
        + 0.20 * np.clip(fluoride / 1.0, 0, 2) / 2
        + 0.22 * np.clip(arsenic / 0.01, 0, 3) / 3
        + 0.12 * np.clip(tds / 500, 0, 3) / 3
        + 0.10 * np.clip(iron / 0.3, 0, 2) / 2
        + 0.08 * np.abs(ph - 7.0) / 2
        + 0.08 * np.clip(chloride / 250, 0, 2) / 2
        + rng.normal(0, 0.05, n)
    ).clip(0, 1)
    return pd.DataFrame(
        {
            "ph": ph, "tds": tds, "conductivity": conductivity, "nitrate": nitrate,
            "fluoride": fluoride, "arsenic": arsenic, "iron": iron, "chloride": chloride,
            "risk_score": latent,
        }
    )


def load_training_frame() -> Tuple["object", Dict[str, object]]:
    """Load curated data if available, else the synthetic generator."""
    return load_or_generate(DATASET_KEY, _synthetic_training_frame)


def train_model(seed: int = 7) -> Dict[str, object]:
    """Fit, evaluate and persist the RandomForest regressor. Returns metrics."""
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
    from sklearn.model_selection import train_test_split

    df, provenance = load_training_frame()
    missing = [f for f in FEATURES if f not in df.columns]
    if missing or "risk_score" not in df.columns:
        raise ValueError(
            f"Training data must contain features {FEATURES} and a 'risk_score' target; missing {missing or ['risk_score']}."
        )

    X = df[FEATURES].astype(float)
    y = df["risk_score"].astype(float).clip(0, 1)
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=seed)

    model = RandomForestRegressor(n_estimators=180, max_depth=6, random_state=seed, n_jobs=-1)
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
                "algorithm": "RandomForestRegressor(n_estimators=180, max_depth=6)",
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


def _exceeded(values: Dict[str, float]) -> List[str]:
    exceeded = []
    for param, (lo, hi) in LIMITS.items():
        v = float(values.get(param, 0.0))
        if param == "ph":
            if v < lo or v > hi:
                exceeded.append(param)
        elif hi is not None and v > hi:
            exceeded.append(param)
    return exceeded


def predict(values: Dict[str, float], provided: Optional[List[str]] = None) -> AquaPrediction:
    import pandas as pd

    bundle = get_bundle()
    model = bundle.model
    row = pd.DataFrame([[float(values.get(f, 0.0)) for f in FEATURES]], columns=FEATURES)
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

    # Genuine ensemble uncertainty: spread of individual tree predictions.
    matrix = row.to_numpy()
    tree_preds = np.array([float(tree.predict(matrix)[0]) for tree in model.estimators_])
    tree_std = float(np.clip(tree_preds.std(), 0.0, 1.0))
    half_width = round(1.96 * tree_std * 100, 2)
    uncertainty = {
        "method": "random_forest_tree_spread",
        "tree_std_score_points": round(tree_std * 100, 2),
        "lower": round(max(0.0, score - half_width), 2),
        "upper": round(min(100.0, score + half_width), 2),
        "n_trees": int(len(tree_preds)),
        "basis": "±1.96σ across tree predictions (approximate 95% interval for the ensemble mean). "
                 "RF spread is not a calibrated posterior.",
    }

    importances = model.feature_importances_
    contributing = [
        {
            "feature": f,
            "label": FEATURE_LABELS[f],
            "value": float(values.get(f, 0.0)),
            "importance": round(float(imp), 4),
            "importance_type": "global_split_importance",
        }
        for f, imp in zip(FEATURES, importances)
    ]
    contributing.sort(key=lambda c: c["importance"], reverse=True)

    exceeded = _exceeded(values)
    recommendations = []
    if exceeded:
        recommendations.append(
            "Laboratory confirmation recommended for exceeded indicators: " + ", ".join(exceeded) + "."
        )
    if score >= 55:
        recommendations.append("Prioritise this location for additional water sampling.")
    recommendations.append("Assess treatment suitability (e.g. RO for TDS, defluoridation, arsenic removal).")
    recommendations.append("Cross-check with CGWB / India-WRIS records where available.")

    if provided is None:
        provided = [f for f in FEATURES if float(values.get(f, 0.0)) != 0.0]
    completeness = len(set(provided)) / len(FEATURES)
    agreement = 1.0 - min(1.0, (1.96 * tree_std) / 0.5)
    confidence = round(float(np.clip(0.4 + 0.4 * agreement + 0.2 * completeness, 0.05, 0.95)), 3)

    return AquaPrediction(
        risk_score=score,
        risk_level=level,
        confidence=confidence,
        contributing=contributing[:5],
        exceeded_parameters=exceeded,
        recommendations=recommendations,
        uncertainty=uncertainty,
    )


# ---------------------------------------------------------------------------
# Spatial interpolation
# ---------------------------------------------------------------------------

def _idw(points: List[Tuple[float, float, float]], grid_lat: np.ndarray, grid_lon: np.ndarray,
         power: float = 2.0) -> np.ndarray:
    """Inverse distance weighting fallback interpolation."""
    lats = np.array([p[0] for p in points])
    lons = np.array([p[1] for p in points])
    vals = np.array([p[2] for p in points])
    out = np.zeros((len(grid_lat), len(grid_lon)))
    for i, glat in enumerate(grid_lat):
        for j, glon in enumerate(grid_lon):
            d = np.sqrt((lats - glat) ** 2 + (lons - glon) ** 2)
            w = 1.0 / np.maximum(d, 1e-6) ** power
            out[i, j] = float(np.sum(w * vals) / np.sum(w)) if np.sum(w) > 0 else float(np.mean(vals))
    return out


def interpolate_surface(samples: List[Dict[str, float]], resolution: int = 24) -> Dict[str, object]:
    """Interpolate a risk surface from samples {latitude, longitude, value}.

    Uses ordinary kriging (with the kriging variance surface) when PyKrige is
    installed, else IDW (no variance estimate). Requires >= 4 samples.
    """
    pts = [
        (float(s["latitude"]), float(s["longitude"]), float(s["value"]))
        for s in samples
        if s.get("latitude") is not None and s.get("longitude") is not None
    ]
    if len(pts) < 4:
        return {
            "available": False,
            "method": None,
            "message": "Insufficient spatial samples for interpolation (need >= 4).",
            "n_samples": len(pts),
        }

    lats = np.array([p[0] for p in pts])
    lons = np.array([p[1] for p in pts])
    lat_pad = max((lats.max() - lats.min()) * 0.2, 0.01)
    lon_pad = max((lons.max() - lons.min()) * 0.2, 0.01)
    grid_lat = np.linspace(lats.min() - lat_pad, lats.max() + lat_pad, resolution)
    grid_lon = np.linspace(lons.min() - lon_pad, lons.max() + lon_pad, resolution)

    method = "idw"
    variance = None
    try:  # Optional: ordinary kriging if PyKrige is available
        from pykrige.ok import OrdinaryKriging

        ok = OrdinaryKriging(lons, lats, np.array([p[2] for p in pts]),
                             variogram_model="linear", verbose=False)
        z, ss = ok.execute("grid", grid_lon, grid_lat)
        grid = np.asarray(z)
        variance = np.asarray(ss)
        method = "ordinary-kriging"
    except Exception:
        grid = _idw(pts, grid_lat, grid_lon)

    message = (
        "Interpolated risk surface - model estimate, NOT laboratory-confirmed values. "
        f"Method: {method}. Sampling density: {len(pts)} points."
    )
    result: Dict[str, object] = {
        "available": True,
        "method": method,
        "n_samples": len(pts),
        "lat_range": [float(grid_lat.min()), float(grid_lat.max())],
        "lon_range": [float(grid_lon.min()), float(grid_lon.max())],
        "resolution": resolution,
        "values": np.round(grid, 3).tolist(),
        "message": message,
    }
    if variance is not None:
        std = np.sqrt(np.maximum(variance, 0))
        result["variance"] = np.round(variance, 3).tolist()
        result["uncertainty"] = {
            "method": "ordinary_kriging_variance",
            "mean_std": round(float(std.mean()), 3),
            "max_std": round(float(std.max()), 3),
            "basis": "Kriging variance from the fitted variogram; grows away from sample points.",
        }
        result["message"] = message + f" Mean kriging std: {std.mean():.2f}."
    else:
        result["uncertainty"] = {
            "method": "none",
            "basis": "IDW provides no variance estimate; uncertainty is not quantified.",
        }
    return result