import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db.models import Base, IngestionJob
from app.db.session import get_db, _validate_database_url
from app.main import app


@pytest.fixture()
def client():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine, tables=[IngestionJob.__table__])
    Session = sessionmaker(bind=engine)

    def _db():
        db = Session()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    app.dependency_overrides[get_db] = _db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_read_only_blocks_refresh_requests(client, monkeypatch):
    monkeypatch.setenv("PUBLIC_READ_ONLY", "1")
    r = client.post("/api/live/trigger", json={})
    assert r.status_code == 403
    jobs = client.get("/api/live/jobs").json()
    assert jobs["read_only"] is True
    assert jobs["jobs"] == []


def test_read_only_blocks_saving_scenarios(client, monkeypatch):
    monkeypatch.setenv("PUBLIC_READ_ONLY", "1")
    r = client.post("/api/optimisation/scenarios", json={"name": "x", "budget": 100000, "weights": {"urgency": 1, "impact": 1, "confidence": 1, "feasibility": 1}})
    assert r.status_code == 403


def test_writable_by_default(client, monkeypatch):
    monkeypatch.delenv("PUBLIC_READ_ONLY", raising=False)
    assert client.get("/api/live/jobs").json()["read_only"] is False
    assert client.post("/api/live/trigger", json={}).status_code == 200


def test_postgres_scheme_is_accepted():
    assert _validate_database_url("postgres://u:p@h/db").startswith("postgresql://")
