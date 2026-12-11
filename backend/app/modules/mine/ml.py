"""MineRegen ML: land degradation analysis and restoration prioritisation.

Pipeline
--------
spectral features -> train/test split -> RandomForest land-cover classifier
-> holdout evaluation (accuracy / macro-F1 / balanced accuracy / baseline)
-> persistence (joblib + metadata) -> inference with probability-based
uncertainty. The restoration priority is a transparent weighted index with a
sensitivity range.

HONESTY NOTE
------------
Spectral indices (NDVI, NDWI, bare-soil fraction) indicate vegetation and
moisture conditions; they do NOT by themselves prove ecological recovery.
The classifier is trained on SYNTHETIC spectral demo data unless a curated
CSV is placed in ``ml/datasets/mine_spectral_training.csv``. Its outputs are
spectral estimates, and the restoration priority is a planning index, not a
measured outcome.
"""

import threading
from dataclasses import dataclass, field
from typing import Dict, List, Optional

import numpy as np

from app.modules.common.model_store import ModelBundle, load_model, save_model
from app.modules.common.training_data import load_or_generate

MODEL_NAME = "random-forest-landcover"
MODEL_VERSION = "mine-regen-v1.2.0"
ARTIFACT_NAME = "mine_landcover_rf"
DATASET_KEY = "mine_spectral_training"

CLASSES = ["vegetation", "bare_soil", "mining_disturbance", "water", "rehabilitated"]
KEEP_CLASSES = ["vegetation", "bare_soil", "mining_disturbance", "water"]
CLASSIFIER_FEATURES = ["ndvi", "ndwi", "bare_fraction", "disturbance_fraction", "nir", "red"]

LIMITATIONS: List[str] = [
    "Spectral indices indicate vegetation/moisture condition - they do NOT prove ecological recovery.",
    "The land-cover classifier is trained on synthetic spectral demo data; real-world accuracy is unproven.",
    "Restoration priority is a transparent weighted planning index, not a measured environmental outcome.",
    "Evidence confidence is a heuristic based on spectral completeness, not a calibrated probability.",
    "Slope, rainfall and closure age are site assumptions unless sourced from stored data.",
    "A positive NDVI trend must be verified with field biodiversity and soil assessment.",
]

CONFIDENCE_BASIS = (
    "Heuristic: 0.55 + 0.25 x spectral_signal_strength + 0.10 x has_ndvi_prior, clipped to [0.05, 0.92]. "
    "spectral_signal_strength = 1 - |NDVI - 0.5| x 2. Not a calibrated probability."
)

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
    priority_range: Dict[str, object]
    factors: List[Dict[str, object]]
    recommendations: List[str]
    confidence: float
    confidence_basis: str = CONFIDENCE_BASIS
    limitations: List[str] = field(default_factory=lambda: list(LIMITATIONS))
    model_name: str = MODEL_NAME
    model_version: str = MODEL_VERSION


def compute_ndvi(nir: float, red: float) -> float:
    denom = nir + red
    return 0.0 if denom == 0 else round((nir - red) / denom, 4)


def compute_ndwi(green: float, nir: float) -> float:
    denom = green + nir
    return 0.0 if denom == 0 else round((green - nir) / denom, 4)


def _synthetic_spectral_frame(n: int = 900, seed: int = 11):
    """Generate SYNTHETIC spectral demo data with rule-derived labels."""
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


def load_training_frame():
    return load_or_generate(DATASET_KEY, _synthetic_spectral_frame)


def train_classifier(seed: int = 11) -> Dict[str, object]:
    """Fit, evaluate and persist the land-cover classifier. Returns metrics."""
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.metrics import accuracy_score, balanced_accuracy_score, f1_score
    from sklearn.model_selection import train_test_split

    df, provenance = load_training_frame()
    missing = [f for f in CLASSIFIER_FEATURES if f not in df.columns]
    if missing or "label" not in df.columns:
        raise ValueError(f"Training data must contain {CLASSIFIER_FEATURES} and 'label'; missing {missing or ['label']}.")

    X, y = df[CLASSIFIER_FEATURES].astype(float), df["label"]
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=seed, stratify=y
    )
    model = RandomForestClassifier(n_estimators=160, max_depth=6, random_state=seed, n_jobs=-1)
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    majority = y_test.value_counts(normalize=True).max() if len(y_test) else 0.0
    metrics = {
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "balanced_accuracy": round(float(balanced_accuracy_score(y_test, pred)), 4),
        "f1_macro": round(float(f1_score(y_test, pred, average="macro")), 4),
        "baseline_majority_accuracy": round(float(majority), 4),
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "classes": sorted(str(c) for c in model.classes_),
        "dataset": provenance["dataset"],
    }

    save_model(
        ARTIFACT_NAME,
        model,
        {
            "model_name": MODEL_NAME,
            "version": MODEL_VERSION,
            "features": CLASSIFIER_FEATURES,
            "target": "land-cover class label",
            "metrics": metrics,
            "training": {
                "dataset": DATASET_KEY,
                "provenance": provenance,
                "seed": seed,
                "test_size": 0.25,
                "algorithm": "RandomForestClassifier(n_estimators=160, max_depth=6)",
            },
            "limitations": LIMITATIONS,
        },
    )
    _cache["bundle"] = ModelBundle(
        name=ARTIFACT_NAME, model=model,
        metadata={"metrics": metrics, "features": CLASSIFIER_FEATURES,
                  "version": MODEL_VERSION, "training": {"provenance": provenance}},
    )
    return metrics


def get_bundle() -> ModelBundle:
    with _lock:
        cached = _cache.get("bundle")
        if isinstance(cached, ModelBundle):
            return cached
        bundle = load_model(ARTIFACT_NAME, expected_features=CLASSIFIER_FEATURES)
        if bundle is None:
            train_classifier()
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
        "features": CLASSIFIER_FEATURES,
        "training": training,
        "limitations": LIMITATIONS,
        "confidence_basis": CONFIDENCE_BASIS,
        "note": (
            "Trained on SYNTHETIC spectral demo data." if training.get("provenance", {}).get("is_simulated")
            else "Trained on a curated dataset - see provenance."
        ) + " Metrics describe the training distribution, not real-world performance.",
    }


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
    sorted_p = np.sort(proba)
    entropy = float(-np.sum(proba * np.log(np.clip(proba, 1e-9, 1))))
    max_entropy = float(np.log(len(proba))) or 1.0
    return {
        "class": str(model.classes_[idx]),
        "confidence": round(float(proba[idx]), 3),
        "probabilities": {str(c): round(float(p), 3) for c, p in zip(model.classes_, proba)},
        "uncertainty": {
            "method": "random_forest_probability_distribution",
            "margin": round(float(sorted_p[-1] - sorted_p[-2]), 4),
            "entropy": round(entropy, 4),
            "normalised_entropy": round(entropy / max_entropy, 4),
            "basis": "Margin and normalised entropy of class probabilities. High entropy = ambiguous spectral class.",
        },
        "limitations": LIMITATIONS[:3],
    }


def _priority_index(parts: Dict[str, float], weights: Dict[str, float]) -> float:
    return round(sum(parts[k] * weights[k] for k in parts) * 100, 2)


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
    """Explainable restoration priority assessment (0..100) with sensitivity range."""
    ndvi_delta = None if ndvi_prior is None else round(ndvi_current - ndvi_prior, 4)

    severity = float(np.clip(
        0.45 * (1 - ndvi_current) + 0.3 * bare_soil_fraction + 0.25 * disturbance_fraction, 0, 1
    ))
    sensitivity = float(np.clip(0.5 * slope_deg / 30 + 0.5 * rainfall_mm / 1500, 0, 1))
    feasibility = float(np.clip(
        0.4 * (1 - slope_deg / 45) + 0.3 * (rainfall_mm / 1500) + 0.3 * min(years_since_closure / 10, 1), 0, 1
    ))
    benefit = float(np.clip(0.65 * severity + 0.35 * sensitivity, 0, 1))
    confidence = float(np.clip(
        0.55 + 0.25 * (1 - abs(ndvi_current - 0.5) * 2) + (0.1 if ndvi_delta is not None else 0), 0, 0.92
    ))

    weights = {"severity": 0.30, "sensitivity": 0.15, "benefit": 0.25, "feasibility": 0.15, "confidence": 0.15}
    parts = {"severity": severity, "sensitivity": sensitivity, "benefit": benefit,
             "feasibility": feasibility, "confidence": confidence}
    explanations = {
        "severity": "Degradation severity (spectral)",
        "sensitivity": "Environmental sensitivity (slope, rainfall)",
        "benefit": "Expected restoration benefit",
        "feasibility": "Restoration feasibility",
        "confidence": "Evidence confidence",
    }
    score = _priority_index(parts, weights)
    factors = [
        {
            "factor": k, "value": round(parts[k], 4), "weight": weights[k],
            "contribution": round(parts[k] * weights[k] * 100, 2), "explanation": explanations[k],
        }
        for k in parts
    ]

    # Sensitivity: perturb each weight by ±10% (renormalised) and record the range.
    perturbed = []
    for k in weights:
        for factor in (0.9, 1.1):
            w = dict(weights)
            w[k] = w[k] * factor
            total = sum(w.values())
            w = {kk: vv / total for kk, vv in w.items()}
            perturbed.append(_priority_index(parts, w))
    priority_range = {
        "min": round(min(perturbed), 2),
        "max": round(max(perturbed), 2),
        "basis": "Range under ±10% perturbation of each scoring weight (renormalised). Weight choice is a judgement, not a measurement.",
    }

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
        priority_range=priority_range,
        factors=factors,
        recommendations=recs,
        confidence=round(confidence, 3),
    )