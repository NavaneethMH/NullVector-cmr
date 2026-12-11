"""API tests for the three environmental modules."""


def test_methane_landfills_and_metrics(client):
    resp = client.get("/api/v1/methane/landfills")
    assert resp.status_code == 200
    rows = resp.json()
    assert len(rows) == 10
    assert all(r["risk_score"] is not None for r in rows)

    metrics = client.get("/api/v1/methane/model-metrics").json()
    assert metrics["model"] == "xgboost"
    assert "mae" in metrics["metrics"]
    assert "SYNTHETIC" in metrics["note"]


def test_methane_site_detail_and_analyze(client):
    site_id = client.get("/api/v1/methane/landfills").json()[0]["site_id"]
    detail = client.get(f"/api/v1/methane/sites/{site_id}")
    assert detail.status_code == 200
    assert "ch4_history" in detail.json()

    analyzed = client.post(f"/api/v1/methane/sites/{site_id}/analyze")
    assert analyzed.status_code == 200
    body = analyzed.json()
    assert 0 <= body["risk_score"] <= 100
    assert body["risk_level"] in {"low", "medium", "high", "critical"}
    assert "not a measured emission rate" in body["note"]


def test_methane_predict_is_recorded(client):
    payload = {
        "site_id": client.get("/api/v1/methane/landfills").json()[0]["site_id"],
        "methane_ppb": 800, "wind_speed": 2, "temperature_c": 30, "dump_area_ha": 40,
        "has_gas_collection": False, "cover_quality": 0.3, "years_operational": 15,
        "waste_volume_tons": 300000,
    }
    resp = client.post("/api/v1/methane/predict", json=payload)
    assert resp.status_code == 200
    assert resp.json()["top_factors"]


def test_aqua_wells_and_interpolation(client):
    wells = client.get("/api/v1/aqua/wells").json()
    assert len(wells) == 10
    interp = client.get("/api/v1/aqua/interpolation").json()
    assert interp["surface"]["available"] is True
    assert interp["surface"]["n_samples"] >= 4


def test_aqua_analyze_flags_exceedance(client):
    wells = client.get("/api/v1/aqua/wells").json()
    # Find the arsenic belt well
    target = next(w for w in wells if "Arsenic" in w["name"])
    resp = client.post(f"/api/v1/aqua/sites/{target['site_id']}/analyze")
    assert resp.status_code == 200
    body = resp.json()
    assert "arsenic" in body["exceeded_parameters"]
    assert body["recommendations"]


def test_aqua_site_detail_history(client):
    wells = client.get("/api/v1/aqua/wells").json()
    detail = client.get(f"/api/v1/aqua/sites/{wells[0]['site_id']}").json()
    assert "parameter_history" in detail
    assert len(detail["parameter_history"]["pH"]) == 3


def test_mine_mines_and_assess(client):
    mines = client.get("/api/v1/mine/mines").json()
    assert len(mines) == 8
    assert all(m["ndvi"] is not None for m in mines)

    payload = {
        "site_id": mines[0]["site_id"], "ndvi_current": 0.2, "ndvi_prior": 0.4,
        "bare_soil_fraction": 0.6, "water_fraction": 0.0,
        "mining_disturbance_fraction": 0.5, "slope_deg": 18, "rainfall_mm": 900,
        "years_since_closure": 4,
    }
    resp = client.post("/api/v1/mine/assess", json=payload)
    assert resp.status_code == 200
    body = resp.json()
    assert body["priority_level"] in {"low", "medium", "high", "critical"}
    assert "not a verified recovery status" in body["note"]


def test_mine_classify(client):
    resp = client.post("/api/v1/mine/classify", json={
        "nir": 0.05, "red": 0.3, "green": 0.1, "bare_fraction": 0.8, "disturbance_fraction": 0.1,
    })
    assert resp.status_code == 200
    assert resp.json()["class"] in {"vegetation", "bare_soil", "mining_disturbance", "water"}


def test_module_404s(client):
    assert client.get("/api/v1/methane/sites/999999").status_code == 404
    assert client.post("/api/v1/aqua/sites/999999/analyze").status_code == 404
    assert client.post("/api/v1/mine/sites/999999/analyze").status_code == 404