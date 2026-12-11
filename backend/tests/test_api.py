from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_aquatrace_wells_and_errors():
    res = client.get("/api/aquatrace/wells?site=aqua-1")
    assert res.status_code == 200
    body = res.json()
    assert len(body["wells"]) == 22
    assert "evidence" in body
    assert body["evidence"]["class"] == "SYNTHETIC"

    res_404 = client.get("/api/aquatrace/wells?site=nope")
    assert res_404.status_code == 404


def test_aquatrace_idw():
    res = client.get("/api/aquatrace/idw?site=aqua-1&parameter=nitrate&power=2")
    assert res.status_code == 200
    body = res.json()
    assert body["evidence"]["class"] == "MODELLED"
    assert len(body["grid"]["features"]) > 0

    assert client.get("/api/aquatrace/idw?site=aqua-1&parameter=xyz").status_code == 400
    assert client.get("/api/aquatrace/idw?site=aqua-1&parameter=nitrate&power=9").status_code == 422


def test_methanemap_series():
    res = client.get("/api/methanemap/series?site=methane-1")
    assert res.status_code == 200
    body = res.json()
    assert body["valid_days"] == len(body["series"])
    assert body["evidence"]["class"] == "SYNTHETIC"


def test_mineregen_change():
    res = client.get("/api/mineregen/change?site=mine-1")
    assert res.status_code == 200
    body = res.json()
    for url in body["images"].values():
        img_res = client.get(url)
        assert img_res.status_code == 200
        assert img_res.headers["content-type"].startswith("image/")


def test_optimisation_and_overview():
    res = client.post(
        "/api/optimisation/allocate",
        json={"budget": 1000000, "weights": {"urgency": 0.4, "impact": 0.3, "confidence": 0.2, "feasibility": 0.1}},
    )
    assert res.status_code == 200
    assert res.json()["total_cost"] <= 1000000

    assert client.post("/api/optimisation/allocate", json={"budget": -1}).status_code == 422

    ov = client.get("/api/dashboard/overview")
    assert ov.status_code == 200
    assert len(ov.json()["top_interventions"]) <= 3
