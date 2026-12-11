from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
W = {"urgency": 3, "impact": 3, "confidence": 2, "feasibility": 2}


def test_sweep_is_monotonic_and_ends_with_everything():
    res = client.post("/api/optimisation/sweep", json={"weights": W, "steps": 12})
    assert res.status_code == 200
    body = res.json()
    pts = body["points"]
    assert pts[0]["budget"] == 0 and pts[0]["selected_count"] == 0
    assert pts[-1]["budget"] == body["full_cost"]
    # More money can never give a lower best score
    scores = [p["total_score"] for p in pts]
    assert scores == sorted(scores)
    for p in pts:
        assert p["total_cost"] <= p["budget"]
        assert sum(p["by_module"].values()) == p["total_cost"]


def test_sweep_rejects_all_zero_weights():
    res = client.post("/api/optimisation/sweep", json={"weights": {"urgency": 0, "impact": 0, "confidence": 0, "feasibility": 0}})
    assert res.status_code == 400


def test_websocket_answers_ping():
    with client.websocket_connect("/ws/live/status") as ws:
        first = ws.receive_json()
        assert first["event"] == "connected"
        assert isinstance(first["jobs"], list)
        ws.send_text("ping")
        assert ws.receive_json() == {"event": "pong"}
