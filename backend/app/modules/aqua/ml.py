"""AquaTrace ML: groundwater contamination risk + spatial interpolation.

HONESTY NOTE
------------
Predictions are model estimates from water-quality indicators. They are
never presented as laboratory-confirmed results. The training data is
SYNTHETIC demo data derived from domain-informed assumptions based on
common Indian groundwater quality standards (BIS 10500 indicative limits);
the model itself is a real RandomForest trained on it.

Spatial interpolation uses ordinary kriging when PyKrige is installed,
otherwise inverse-distance weighting (IDW) is used and clearly labelled.
"""

import threading
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np

MODEL_NAME = "random-forest"
MODEL_VERSION = "aqua-risk-v1.0.0"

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
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def _synthetic_training_frame(n: int = 800, seed: int = 7):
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
            "ph": ph,
            "tds": tds,
            "conductivity": conductivity,
            "nitrate": nitrate,
            "fluoride": fluoride,
            "arsenic": arsenic,
            "iron": iron,
            "chloride": chloride,
            "risk_score": latent,
        }
    )


def train_model(seed: int = 7) -> Dict[str, object]:
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.metrics import mean_absolute_error, r2_score
    from sklearn.model_selection import train_test_split

    df = _synthetic_training_frame(seed=seed)
    X, y = df[FEATURES], df["risk_score"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25, random_state=seed)
    model = RandomForestRegressor(n_estimators=180, max_depth=6, random_state=seed, n_jobs=-1)
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {
        "mae": round(float(mean_absolute_error(y_test, pred)), 4),
        "r2": round(float(r2_score(y_test, pred)), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "dataset": "synthetic-demo-aqua-v1",
    }
    _cache["model"] = model
    _cache["metrics"] = metrics
    return metrics


def get_model():
    with _lock:
        if "model" not in _cache:
            train_model()
        return _cache["model"]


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


def predict(values: Dict[str, float]) -> AquaPrediction:
    import pandas as pd

    model = get_model()
    row = pd.DataFrame([[float(values.get(f, 0.0)) for f in FEATURES]], columns=FEATURES)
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

    importances = model.feature_importances_
    contributing = [
        {
            "feature": f,
            "label": FEATURE_LABELS[f],
            "value": float(values.get(f, 0.0)),
            "importance": round(float(imp), 4),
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

    provided = sum(1 for f in FEATURES if float(values.get(f, 0.0)) != 0.0)
    confidence = round(min(0.95, 0.5 + 0.055 * provided), 3)

    return AquaPrediction(
        risk_score=score,
        risk_level=level,
        confidence=confidence,
        contributing=contributing[:5],
        exceeded_parameters=exceeded,
        recommendations=recommendations,
    )


# ---------------------------------------------------------------------------
# Spatial interpolation
# ---------------------------------------------------------------------------

def _idw(points: List[Tuple[float, float, float]], grid_lat: np.ndarray, grid_lon: np.ndarray, power: float = 2.0):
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


def interpolate_surface(
    samples: List[Dict[str, float]], resolution: int = 24
) -> Dict[str, object]:
    """Interpolate a risk surface from samples {latitude, longitude, value}.

    Returns a gridded surface plus which method was used. Requires at least
    4 samples; otherwise returns a sparse-sampling message.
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
    grid = None
    try:  # Optional: ordinary kriging if PyKrige is available
        from pykrige.ok import OrdinaryKriging

        ok = OrdinaryKriging(lons, lats, np.array([p[2] for p in pts]), variogram_model="linear", verbose=False)
        z, _ = ok.execute("grid", grid_lon, grid_lat)
        grid = np.asarray(z)
        method = "ordinary-kriging"
    except Exception:
        grid = _idw(pts, grid_lat, grid_lon)

    return {
        "available": True,
        "method": method,
        "n_samples": len(pts),
        "lat_range": [float(grid_lat.min()), float(grid_lat.max())],
        "lon_range": [float(grid_lon.min()), float(grid_lon.max())],
        "resolution": resolution,
        "values": np.round(grid, 3).tolist(),
        "message": (
            "Interpolated risk surface - model estimate, NOT laboratory-confirmed values. "
            f"Method: {method}. Sampling density: {len(pts)} points."
        ),
    }