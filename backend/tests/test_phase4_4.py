import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db.models import Base, IngestionJob
from app.db.session import get_db
from app.ingestion.pipeline import create_job, update_job_status
from app.main import app


@pytest.fixture()
def db_session_and_client():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine, tables=[IngestionJob.__table__])
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
            db.commit()
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        db = TestingSessionLocal()
        yield db, client
        db.close()
    app.dependency_overrides.clear()


def test_pipeline_states_and_duplicate_prevention(db_session_and_client):
    db, _ = db_session_and_client
    job = create_job(db, "test-src", "aqua-1", "wells", "2024-05-01")
    assert job["status"] == "PENDING"
    with pytest.raises(ValueError):
        create_job(db, "test-src", "aqua-1", "wells", "2024-05-01")

    done = update_job_status(db, job["job_id"], "COMPLETED")
    assert done["status"] == "COMPLETED"


def test_live_jobs_and_websocket(db_session_and_client):
    _, client = db_session_and_client
    res = client.get("/api/live/jobs")
    assert res.status_code == 200
    assert "jobs" in res.json()

    with client.websocket_connect("/ws/live/status") as ws:
        msg = ws.receive_json()
        assert msg["event"] == "connected"
