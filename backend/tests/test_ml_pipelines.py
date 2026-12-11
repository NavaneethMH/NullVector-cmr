"""Tests for ML pipeline guarantees: persistence, uncertainty, determinism, provenance."""

import pytest

from app.modules.aqua import ml as aqua_ml
from app.modules.common.model_store import load_model, load_metadata, registry
from app.modules.methane import ml as methane_ml
from app.modules.mine import ml as mine_ml


# --------------------------------------------------------------------------
# Persistence
# --------------------------------------------------------------------------
@pytest.mark.parametrize(
    "module,artifact,features,train",
    [
        (methane_ml, methane_ml.ARTIFACT_NAME, methane_ml.FEATURES, methane_ml.train_model),
        (aqua_ml, aqua_ml.ARTIFACT_NAME, aqua_ml.FEATURES, aqua_ml.train_model),
        (mine_ml, mine_ml.ARTIFACT_NAME, mine_ml.CLASSIFIER_FEATURES, mine_ml.train_classifier),
    ],
)
def test_model_persists_with_metadata(module, artifact, features, train):
    train()
    bundle = load_model(artifact, expected_features=features)
    assert bundle is not None, "persisted model should load with matching schema"
    meta = load_metadata(artifact)
    assert meta is not None
    assert meta["features"] == features
    assert meta["metrics"], "metrics must be stored"
    assert meta["training"]["provenance"]["dataset"]
    assert meta["limitations"], "limitations must be stored"
    assert artifact in registry()


def test_stale_schema_is_rejected():
    methane_ml.train_model()
    assert load_model(methane_ml.ARTIFACT_NAME, expected_features=["wrong_feature"]) is None


# --------------------------------------------------------------------------
# Determinism / reproducibility
# --------------------------------------------------------------------------
def test_training_is_deterministic_with_fixed_seed():
    first = methane_ml.train_model(seed=42)
    second = methane_ml.train_model(seed=42)
    assert first == second


def test_inference_is_deterministic():
    features = {
        "methane_ppb": 800, "wind_speed": 2.0, "temperature_c": 30.0, "dump_area_ha": 40.0,
        "has_gas_collection": 0.0, "cover_quality": 0.3, "years_operational": 15.0,
        "waste_volume_tons": 300_000.0,
    }
    a = methane_ml.predict(dict(features))
    b = methane_ml.predict(dict(features))
    assert (a.risk_score, a.risk_level, a.confidence) == (b.risk_score, b.risk_level, b.confidence)


# --------------------------------------------------------------------------
# Uncertainty reporting
# --------------------------------------------------------------------------
def test_aqua_uncertainty_is_an_interval_containing_the_score():
    result = aqua_ml.predict(
        {"ph": 7.0, "tds": 900, "conductivity": 1500, "nitrate": 40,
         "fluoride": 1.5, "arsenic": 0.03, "iron": 0.8, "chloride": 200}
    )
    u = result.uncertainty
    assert u["method"] == "random_forest_tree_spread"
    assert u["lower"] <= result.risk_score <= u["upper"]
    assert u["n_trees"] > 0
    assert 0 <= u["lower"] <= 100 and 0 <= u["upper"] <= 100
    assert "not a calibrated posterior" in u["basis"]


def test_aqua_confidence_is_bounded_and_documented():
    result = aqua_ml.predict({"ph": 7.0, "tds": 500})
    assert 0 <= result.confidence <= 1
    assert "not a calibrated probability" in result.confidence_basis.lower()


def test_methane_uncertainty_band():
    result = methane_ml.predict({
        "methane_ppb": 900, "wind_speed": 1.5, "temperature_c": 32, "dump_area_ha": 80,
        "has_gas_collection": 0, "cover_quality": 0.2, "years_operational": 20,
        "waste_volume_tons": 900_000,
    })
    u = result.uncertainty
    assert u["lower"] <= result.risk_score <= u["upper"]
    assert "Not a calibrated prediction interval" in u["basis"] or "not a calibrated" in u["basis"].lower()
    assert result.limitations


def test_mine_classifier_reports_entropy_and_margin():
    result = mine_ml.classify_landcover(
        ndvi=0.55, ndwi=0.0, bare_fraction=0.35, disturbance_fraction=0.3, nir=0.3, red=0.15
    )
    u = result["uncertainty"]
    assert 0 <= u["margin"] <= 1
    assert 0 <= u["normalised_entropy"] <= 1
    assert abs(sum(result["probabilities"].values()) - 1) < 0.01


def test_mine_priority_range_contains_score():
    result = mine_ml.assess(ndvi_current=0.15, ndvi_prior=0.4, bare_soil_fraction=0.7,
                            disturbance_fraction=0.6)
    pr = result.priority_range
    assert pr["min"] <= result.priority_score <= pr["max"]
    assert "judgement" in pr["basis"]


def test_kriging_variance_surface_when_available():
    samples = [
        {"latitude": 20.0, "longitude": 78.0, "value": 20},
        {"latitude": 20.5, "longitude": 78.5, "value": 50},
        {"latitude": 21.0, "longitude": 79.0, "value": 70},
        {"latitude": 21.5, "longitude": 77.5, "value": 35},
    ]
    surface = aqua_ml.interpolate_surface(samples, resolution=6)
    assert surface["available"] is True
    assert surface["uncertainty"]["method"] in {"ordinary_kriging_variance", "none"}
    if surface["method"] == "ordinary-kriging":
        assert len(surface["variance"]) == 6
        assert surface["uncertainty"]["max_std"] >= surface["uncertainty"]["mean_std"]


# --------------------------------------------------------------------------
# Curated-data provenance hook
# --------------------------------------------------------------------------
def test_provenance_of_generated_data_is_marked_simulated():
    _, provenance = methane_ml.load_training_frame()
    assert provenance["is_simulated"] is True
    assert provenance["source"] == "generator"
    assert "Not real environmental measurements" in provenance["note"]