"""API tests for model cards, input provenance and uncertainty reporting."""


def test_model_cards_endpoint(client):
    resp = client.get("/api/v1/models/cards")
    assert resp.status_code == 200
    body = resp.json()
    for key in ("methane", "aqua", "mine"):
        card = body[key]
        assert card["metrics"]
        assert card["limitations"]
        assert card["confidence_basis"]
        assert card["training"]["provenance"]["dataset"]
    assert "do not establish real-world accuracy" in body["note"]


def test_model_registry_endpoint(client):
    resp = client.get("/api/v1/models/registry")
    assert resp.status_code == 200
    reg = resp.json()
    assert any(k.startswith("methane") for k in reg)
    assert all("is_simulated_data" in v for v in reg.values())


def test_methane_analyze_reports_input_provenance(client):
    site_id = client.get("/api/v1/methane/landfills").json()[0]["site_id"]
    body = client.post(f"/api/v1/methane/sites/{site_id}/analyze").json()

    provenance = body["inputs_used"]
    # Landfill attributes now come from the database, not hardcoded values.
    assert provenance["years_operational"]["source"] == "landfill_sites.years_operational"
    assert provenance["waste_volume_tons"]["source"] == "landfill_sites.waste_volume_tons"
    assert provenance["dump_area_ha"]["source"] == "landfill_sites.area_hectares"
    assert provenance["has_gas_collection"]["source"] == "landfill_sites.has_gas_collection"
    # No wind/temperature observations are stored, so they must be declared assumed.
    assert "wind_speed" in body["assumed_inputs"]
    assert provenance["wind_speed"]["source"] == "assumed_default"

    assert body["uncertainty"]["lower"] <= body["risk_score"] <= body["uncertainty"]["upper"]
    assert body["limitations"]
    assert body["confidence_basis"]


def test_aqua_analyze_reports_uncertainty_and_assumed_inputs(client):
    wells = client.get("/api/v1/aqua/wells").json()
    body = client.post(f"/api/v1/aqua/sites/{wells[0]['site_id']}/analyze").json()

    assert body["uncertainty"]["method"] == "random_forest_tree_spread"
    assert body["uncertainty"]["lower"] <= body["risk_score"] <= body["uncertainty"]["upper"]
    # All 8 parameters are stored for seeded wells, so nothing is assumed.
    assert body["assumed_inputs"] == []
    assert body["limitations"]
    assert "not laboratory-confirmed" in body["note"]


def test_mine_analyze_reports_priority_range(client):
    mine_id = client.get("/api/v1/mine/mines").json()[0]["site_id"]
    body = client.post(f"/api/v1/mine/sites/{mine_id}/analyze").json()

    pr = body["priority_range"]
    assert pr["min"] <= body["priority_score"] <= pr["max"]
    assert body["confidence_basis"]
    assert body["limitations"]


def test_aqua_interpolation_exposes_uncertainty(client):
    body = client.get("/api/v1/aqua/interpolation").json()
    surface = body["surface"]
    assert surface["available"] is True
    assert "uncertainty" in surface
    if surface["method"] == "ordinary-kriging":
        assert surface["uncertainty"]["method"] == "ordinary_kriging_variance"
        assert "Mean kriging std" in surface["message"]