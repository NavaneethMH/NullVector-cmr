import numpy as np
import pytest
from app.analysis.landcover_rf import train_landcover_rf, validate_training_dataset


def test_landcover_rf_requires_sufficient_samples():
    X = np.zeros((10, 4))
    y = np.array(["veg"] * 5 + ["bare"] * 5)
    with pytest.raises(ValueError, match="at least 50"):
        validate_training_dataset(X, y, min_per_class=50)


def test_landcover_rf_spatial_group_split():
    rng = np.random.default_rng(42)
    X = np.vstack([rng.normal(0, 1, (60, 4)), rng.normal(3, 1, (60, 4))])
    y = np.array(["veg"] * 60 + ["bare"] * 60)
    groups = np.repeat(np.arange(12), 10)
    res = train_landcover_rf(X, y, spatial_groups=groups, n_estimators=20, min_per_class=50)
    assert res["evidence_class"] == "MODELLED"
    assert 0.0 <= res["overall_accuracy"] <= 1.0
    assert len(res["confusion_matrix"]) == 2
