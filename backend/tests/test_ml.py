"""Unit tests for the ML modules (training and prediction, no database)."""

from app.modules.aqua import ml as aqua_ml
from app.modules.methane import ml as methane_ml
from app.modules.mine import ml as mine_ml


def test_methane_model_trains_and_predicts():
    metrics = methane_ml.train_model()
    assert 0 <= metrics["mae"] <= 1
    assert metrics["n_train"] > 0

    low = methane_ml.predict({
        "methane_ppb": 420, "wind_speed": 6, "temperature_c": 28, "dump_area_ha": 5,
        "has_gas_collection": 1, "cover_quality": 0.9, "years_operational": 3,
        "waste_volume_tons": 20_000,
    })
    high = methane_ml.predict({
        "methane_ppb": 1200, "wind_speed": 0.5, "temperature_c": 34, "dump_area_ha": 110,
        "has_gas_collection": 0, "cover_quality": 0.1, "years_operational": 30,
        "waste_volume_tons": 1_500_000,
    })
    assert high.risk_score > low.risk_score
    assert 0 <= low.risk_score <= 100
    assert high.risk_level in {"medium", "high", "critical"}
    assert high.recommendations
    assert high.top_factors


def test_aqua_model_trains_and_flags_exceedance():
    metrics = aqua_ml.train_model()
    assert 0 <= metrics["mae"] <= 1

    clean = aqua_ml.predict({"ph": 7.1, "tds": 200, "conductivity": 300, "nitrate": 5,
                             "fluoride": 0.3, "arsenic": 0.001, "iron": 0.1, "chloride": 30})
    dirty = aqua_ml.predict({"ph": 6.2, "tds": 2200, "conductivity": 4000, "nitrate": 120,
                             "fluoride": 4.0, "arsenic": 0.12, "iron": 2.0, "chloride": 900})
    assert dirty.risk_score > clean.risk_score
    assert "arsenic" in dirty.exceeded_parameters
    assert "fluoride" in dirty.exceeded_parameters
    assert dirty.recommendations


def test_aqua_interpolation_needs_enough_samples():
    result = aqua_ml.interpolate_surface([{"latitude": 20, "longitude": 78, "value": 50}])
    assert result["available"] is False

    samples = [
        {"latitude": 20.0, "longitude": 78.0, "value": 20},
        {"latitude": 20.5, "longitude": 78.5, "value": 50},
        {"latitude": 21.0, "longitude": 79.0, "value": 70},
        {"latitude": 21.5, "longitude": 77.5, "value": 35},
    ]
    result = aqua_ml.interpolate_surface(samples, resolution=8)
    assert result["available"] is True
    assert result["method"] in {"idw", "ordinary-kriging"}
    assert len(result["values"]) == 8
    assert "NOT laboratory-confirmed" in result["message"]


def test_mine_ndvi_math():
    assert mine_ml.compute_ndvi(0.5, 0.1) == 0.6667
    assert mine_ml.compute_ndvi(0, 0) == 0.0
    assert mine_ml.compute_ndwi(0.3, 0.1) == 0.5


def test_mine_assessment_trends_and_bounds():
    degrading = mine_ml.assess(ndvi_current=0.15, ndvi_prior=0.45, bare_soil_fraction=0.8,
                               disturbance_fraction=0.7, slope_deg=25, rainfall_mm=1200)
    improving = mine_ml.assess(ndvi_current=0.6, ndvi_prior=0.3, bare_soil_fraction=0.15,
                               disturbance_fraction=0.1, slope_deg=5, rainfall_mm=1100)
    assert degrading.vegetation_trend == "degrading"
    assert improving.vegetation_trend == "improving"
    assert degrading.priority_score > improving.priority_score
    assert 0 <= degrading.priority_score <= 100
    assert degrading.recommendations
    # factors are transparent and sum to the score
    assert abs(sum(f["contribution"] for f in degrading.factors) - degrading.priority_score) < 0.1


def test_mine_landcover_classifier():
    metrics = mine_ml.train_classifier()
    assert metrics["accuracy"] > 0.5
    result = mine_ml.classify_landcover(ndvi=0.7, ndwi=0.1, bare_fraction=0.1,
                                        disturbance_fraction=0.05, nir=0.4, red=0.1)
    assert result["class"] in mine_ml.CLASSES
    assert 0 <= result["confidence"] <= 1