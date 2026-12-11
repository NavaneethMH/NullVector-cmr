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
