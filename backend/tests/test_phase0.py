from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "version": "0.1"}


def test_sites():
    res = client.get("/api/sites")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) == 3
    modules = {item["module"] for item in data}
    assert modules == {"aquatrace", "methanemap", "mineregen"}
