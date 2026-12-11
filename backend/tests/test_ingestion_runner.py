"""A refresh job is COMPLETED only when the real data work reports success."""
import sys
import time

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.models import Base, IngestionJob
from app.db.session import get_db
from app.ingestion import runner
from app.main import app

SECRET = "test-callback-secret"


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine, tables=[IngestionJob.__table__])
    Session = sessionmaker(bind=engine)
    monkeypatch.setattr(runner, "SessionFactory", Session)

    def _db():
        db = Session()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    for k in ("PUBLIC_READ_ONLY", "INGESTION_RUNNER", "GITHUB_DISPATCH_TOKEN", "SUPABASE_URL", "SUPABASE_JWT_SECRET"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("INGESTION_CALLBACK_SECRET", SECRET)
    app.dependency_overrides[get_db] = _db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _status(client, job_id):
    return next(j for j in client.get("/api/live/jobs").json()["jobs"] if j["job_id"] == job_id)


def _wait_for(client, job_id, wanted, seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        j = _status(client, job_id)
        if j["status"] in wanted:
            return j
        time.sleep(0.1)
    return _status(client, job_id)


def test_copernicus_keys_alone_no_longer_mark_a_job_completed(client, monkeypatch):
    monkeypatch.setenv("COPERNICUS_CLIENT_ID", "x")
    monkeypatch.setenv("COPERNICUS_CLIENT_SECRET", "y")
    job = client.post("/api/live/trigger", json={}).json()
    assert job["status"] == "FAILED"
    assert "no refresh runner" in job["error"].lower()


def test_local_runner_completes_only_when_the_work_succeeds(client, monkeypatch):
    monkeypatch.setenv("INGESTION_RUNNER", "local")
    monkeypatch.setattr(runner, "local_commands", lambda: [[sys.executable, "-c", "print('fetched 3 passes')"]])
    job = client.post("/api/live/trigger", json={"acquisition_date": "2026-12-01"}).json()
    assert job["status"] == "RUNNING"
    done = _wait_for(client, job["job_id"], {"COMPLETED", "FAILED"})
    assert done["status"] == "COMPLETED", done


def test_local_runner_retries_then_fails_with_the_reason(client, monkeypatch):
    monkeypatch.setenv("INGESTION_RUNNER", "local")
    monkeypatch.setattr(runner, "local_commands", lambda: [[sys.executable, "-c", "import sys; sys.exit('Earth Search timed out')"]])
    job = client.post("/api/live/trigger", json={"acquisition_date": "2026-12-02"}).json()
    done = _wait_for(client, job["job_id"], {"COMPLETED", "FAILED"})
    assert done["status"] == "FAILED"
    assert done["retries"] == done["max_retries"]
    assert "Earth Search timed out" in done["error"]


def test_github_runner_dispatches_and_waits_for_the_callback(client, monkeypatch):
    monkeypatch.setenv("INGESTION_RUNNER", "github")
    monkeypatch.setenv("GITHUB_DISPATCH_TOKEN", "ghp_test")
    calls = []

    class Resp:
        status_code = 204
        text = ""

    def fake_post(url, json=None, headers=None, timeout=None):  # mocked GitHub API
        calls.append((url, json))
        return Resp()

    monkeypatch.setattr(runner.requests, "post", fake_post)
    job = client.post("/api/live/trigger", json={"acquisition_date": "2026-12-03"}).json()
    assert job["status"] == "RUNNING"
    assert calls and calls[0][1]["inputs"]["job_id"] == job["job_id"]

    # Without the secret, nobody can mark it done
    bad = client.post(f"/api/live/jobs/{job['job_id']}/result", json={"status": "COMPLETED"})
    assert bad.status_code == 401
    ok = client.post(f"/api/live/jobs/{job['job_id']}/result", json={"status": "COMPLETED"},
                     headers={"Authorization": f"Bearer {SECRET}"})
    assert ok.status_code == 200
    assert _status(client, job["job_id"])["status"] == "COMPLETED"


def test_github_failure_is_retried_then_reported(client, monkeypatch):
    monkeypatch.setenv("INGESTION_RUNNER", "github")
    monkeypatch.setenv("GITHUB_DISPATCH_TOKEN", "ghp_test")

    class Resp:
        status_code = 204
        text = ""

    dispatches = []
    monkeypatch.setattr(runner.requests, "post", lambda url, **kw: dispatches.append(kw) or Resp())
    job = client.post("/api/live/trigger", json={"acquisition_date": "2026-12-04"}).json()
    auth = {"Authorization": f"Bearer {SECRET}"}
    for _ in range(job["max_retries"]):
        r = client.post(f"/api/live/jobs/{job['job_id']}/result", json={"status": "FAILED", "error": "proxy reset"}, headers=auth)
        assert r.json()["status"] == "RUNNING"  # sent again
    final = client.post(f"/api/live/jobs/{job['job_id']}/result", json={"status": "FAILED", "error": "proxy reset"}, headers=auth).json()
    assert final["status"] == "FAILED" and "proxy reset" in final["error"]
    assert len(dispatches) == 1 + job["max_retries"]


def test_citizens_cannot_start_refreshes(client, monkeypatch):
    from app.auth import supabase_auth
    app.dependency_overrides[supabase_auth.verify_supabase_token] = lambda: {"sub": "u1", "role": "citizen", "auth_mode": "supabase"}
    try:
        assert client.post("/api/live/trigger", json={}).status_code == 403
    finally:
        app.dependency_overrides.pop(supabase_auth.verify_supabase_token, None)
