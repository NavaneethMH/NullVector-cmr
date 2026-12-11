import time
import jwt
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_save_and_list_scenarios():
    res = client.post(
        "/api/optimisation/scenarios",
        json={
            "name": "Balanced 25L",
            "budget": 2500000,
            "weights": {"urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2},
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["name"] == "Balanced 25L"
    assert body["total_cost"] <= 2500000

    list_res = client.get("/api/optimisation/scenarios")
    assert list_res.status_code == 200
    assert len(list_res.json()["scenarios"]) >= 1


def test_invalid_scenario_rejected():
    res = client.post(
        "/api/optimisation/scenarios",
        json={"name": "", "budget": -100, "weights": {"urgency": 1, "impact": 1, "confidence": 1, "feasibility": 1}},
    )
    assert res.status_code == 422


def test_scenario_user_isolation(monkeypatch):
    secret = "test-scenario-isolation-secret"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)

    tok_a = jwt.encode({"sub": "user-a", "exp": int(time.time()) + 300}, secret, algorithm="HS256")
    tok_b = jwt.encode({"sub": "user-b", "exp": int(time.time()) + 300}, secret, algorithm="HS256")

    res_a = client.post(
        "/api/optimisation/scenarios",
        headers={"Authorization": f"Bearer {tok_a}"},
        json={"name": "User A Plan", "budget": 1000000, "weights": {"urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2}},
    )
    assert res_a.status_code == 200

    list_b = client.get("/api/optimisation/scenarios", headers={"Authorization": f"Bearer {tok_b}"})
    assert list_b.status_code == 200
    assert all(s["name"] != "User A Plan" for s in list_b.json()["scenarios"])
