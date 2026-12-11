"""API tests for health, sites CRUD and the Command Center."""

from tests.conftest import POSTGRES_AVAILABLE  # noqa: F401


def test_health(client):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_root(client):
    resp = client.get("/")
    assert resp.status_code == 200
    assert resp.json()["name"] == "TerraSentinel"


def test_list_sites_with_module_filter(client):
    resp = client.get("/api/v1/sites", params={"module": "methane"})
    assert resp.status_code == 200
    sites = resp.json()
    assert len(sites) == 10
    assert all(s["module"] == "methane" for s in sites)
    assert all(s["latitude"] is not None for s in sites)


def test_site_crud_roundtrip(client):
    payload = {
        "name": "Pytest Well", "module": "aqua", "region": "Pytest Region",
        "latitude": 25.5, "longitude": 78.5,
    }
    created = client.post("/api/v1/sites", json=payload)
    assert created.status_code == 201
    site_id = created.json()["id"]
    assert created.json()["latitude"] == 25.5

    fetched = client.get(f"/api/v1/sites/{site_id}")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Pytest Well"

    patched = client.patch(f"/api/v1/sites/{site_id}", json={"status": "inactive"})
    assert patched.status_code == 200
    assert patched.json()["status"] == "inactive"

    deleted = client.delete(f"/api/v1/sites/{site_id}")
    assert deleted.status_code == 204
    assert client.get(f"/api/v1/sites/{site_id}").status_code == 404


def test_site_validation_rejects_bad_module(client):
    resp = client.post("/api/v1/sites", json={"name": "Bad", "module": "nuclear"})
    assert resp.status_code == 422


def test_command_center_overview(client):
    resp = client.get("/api/v1/command-center/overview")
    assert resp.status_code == 200
    body = resp.json()
    assert body["total_sites"] >= 28
    assert 0 <= body["overall_risk_index"] <= 100
    assert set(body["module_summary"].keys()) == {"methane", "aqua", "mine"}
    assert body["high_risk_locations"]
    assert "SYNTHETIC" in body["data_note"]


def test_hotspots(client):
    resp = client.get("/api/v1/command-center/hotspots", params={"min_score": 50})
    assert resp.status_code == 200
    assert all(h["score"] >= 50 for h in resp.json())