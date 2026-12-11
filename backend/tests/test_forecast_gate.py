"""A forecast is shown only if its model beat 'same month last year' on the unseen test year."""
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "train_forecasts", Path(__file__).resolve().parents[1] / "scripts" / "live_data" / "train_forecasts.py")
tf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tf)

BASE = "Same month last year (baseline)"


def test_a_model_that_beats_the_baseline_is_shown():
    models = [{"name": BASE, "test_mae": 0.061}, {"name": "Trend", "test_mae": 0.058}]
    ok, reason = tf.deployable(models, "Trend")
    assert ok and reason is None


def test_a_model_that_loses_to_the_baseline_is_withheld_with_a_reason():
    models = [{"name": BASE, "test_mae": 11.3}, {"name": "Trend", "test_mae": 17.1}]
    ok, reason = tf.deployable(models, "Trend")
    assert not ok
    assert "17.1" in reason and "11.3" in reason


def test_a_model_with_no_test_score_is_withheld():
    ok, _ = tf.deployable([{"name": BASE, "test_mae": 1.0}, {"name": "Trend", "test_mae": None}], "Trend")
    assert not ok
