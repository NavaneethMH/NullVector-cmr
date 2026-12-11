import pytest
from fastapi.testclient import TestClient
from app.ingestion.pipeline import create_job, update_job_status
from app.main import app

client = TestClient(app)


def test_pipeline_states_and_duplicate_prevention():
    job = create_job("test-src", "aqua-1", "wells", "2024-05-01")
    assert job["status"] == "PENDING"
    with pytest.raises(ValueError):
        create_job("test-src", "aqua-1", "wells", "2024-05-01")

    done = update_job_status(job["job_id"], "COMPLETED")
    assert done["status"] == "COMPLETED"
    with pytest.raises(ValueError):
        create_job("test-src", "aqua-1", "wells", "2024-05-01")


def test_live_jobs_and_websocket():
    res = client.get("/api/live/jobs")
    assert res.status_code == 200
    assert "jobs" in res.json()

    with client.websocket_connect("/ws/live/status") as ws:
        msg = ws.receive_json()
        assert msg["event"] == "connected"
