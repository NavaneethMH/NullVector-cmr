import numpy as np
import pytest
from app.analysis.idw import idw_point
from app.analysis.methane_anomaly import detect_methane_anomalies
from app.analysis.ndvi_stats import classify_ndvi_change, compute_ndvi
from app.analysis.optimiser import allocate_interventions, normalise_weights
from app.analysis.water_limits import check_parameter, evaluate_well


def test_water_limits():
    assert check_parameter("nitrate", 30)["status"] == "WITHIN"
    assert check_parameter("nitrate", 45)["status"] == "WITHIN"
    assert check_parameter("nitrate", 52)["status"] == "ABOVE_PERMISSIBLE"
    assert check_parameter("tds", 820)["status"] == "ABOVE_ACCEPTABLE"
    assert check_parameter("fluoride", 1.2)["status"] == "ABOVE_ACCEPTABLE"
    assert check_parameter("ph", 6.0)["status"] == "ABOVE_PERMISSIBLE"
    assert check_parameter("arsenic", None)["status"] == "NOT_MEASURED"
    _, worst, _ = evaluate_well({"tds": 820, "nitrate": 52})
    assert worst == "ABOVE_PERMISSIBLE"


def test_idw():
    wx = np.array([0.0, 100.0])
    wy = np.array([0.0, 0.0])
    vals = np.array([10.0, 20.0])
    v_exact, _ = idw_point(0.0, 0.0, wx, wy, vals, power=2)
    assert v_exact == 10.0
    v_mid, _ = idw_point(50.0, 0.0, wx, wy, vals, power=2)
    assert v_mid == pytest.approx(15.0, abs=0.001)


def test_methane_anomaly():
    const_rows = [{"date": f"2024-01-{i+1:02d}", "xch4_ppb": 1900.0, "qa_value": 0.8} for i in range(15)]
    res = detect_methane_anomalies(const_rows)
    assert res["anomaly_count"] == 0
    assert res["sufficient_data"] is False

    spike_rows = [{"date": f"2024-01-{i+1:02d}", "xch4_ppb": 1900.0 + (i % 3), "qa_value": 0.8} for i in range(20)]
    spike_rows.append({"date": "2024-01-21", "xch4_ppb": 2100.0, "qa_value": 0.8})
    res2 = detect_methane_anomalies(spike_rows)
    assert res2["anomaly_count"] == 1
    assert res2["sufficient_data"] is True


def test_ndvi_stats():
    ndvi = compute_ndvi(np.array([0.5, 0.0]), np.array([0.1, 0.0]))
    assert ndvi[0] == pytest.approx(0.6667, abs=0.001)
    assert np.isnan(ndvi[1])

    delta = np.full((10, 10), -0.5)
    stats = classify_ndvi_change(delta, threshold=0.2, pixel_area_m2=100.0)
    assert stats["loss_ha"] == 1.0

    boundary = np.array([-0.2])
    stats_b = classify_ndvi_change(boundary, threshold=0.2, pixel_area_m2=100.0)
    assert stats_b["loss_ha"] == 0.0
    assert stats_b["no_change_ha"] == 0.01


def test_optimiser():
    items = [
        {"id": "A", "name": "A", "module": "aquatrace", "site": "aqua-1", "cost_inr": 50000, "urgency": 5, "impact": 4, "confidence": 4, "feasibility": 5, "basis": "est"},
        {"id": "B", "name": "B", "module": "methanemap", "site": "methane-1", "cost_inr": 200000, "urgency": 4, "impact": 4, "confidence": 4, "feasibility": 4, "basis": "est"},
        {"id": "C", "name": "C", "module": "mineregen", "site": "mine-1", "cost_inr": 1500000, "urgency": 3, "impact": 5, "confidence": 3, "feasibility": 3, "basis": "est"},
    ]
    w = {"urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2}
    nw = normalise_weights(w)
    assert nw == {"urgency": 0.3, "impact": 0.3, "confidence": 0.2, "feasibility": 0.2}

    res = allocate_interventions(items, budget=300000, weights=w)
    assert {i["id"] for i in res["selected"]} == {"A", "B"}
    assert res["total_cost"] <= 300000

    res_low = allocate_interventions(items, budget=10000, weights=w)
    assert res_low["selected"] == []
    assert res_low["message"] is not None

    with pytest.raises(ValueError):
        normalise_weights({"urgency": 0, "impact": 0, "confidence": 0, "feasibility": 0})
