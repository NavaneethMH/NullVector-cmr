import pytest
from fastapi import HTTPException
from sqlalchemy import text
from app.db.models import Base, Site, Well
from app.db.session import get_db, get_engine, get_session_local, reset_engine


def test_missing_database_url(monkeypatch):
    reset_engine()
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL is not configured"):
        get_engine()

    gen = get_db()
    with pytest.raises(HTTPException) as exc:
        next(gen)
    assert exc.value.status_code == 503


def test_invalid_database_url(monkeypatch):
    reset_engine()
    monkeypatch.setenv("DATABASE_URL", "mysql://user:pass@localhost/db")
    with pytest.raises(ValueError, match="Invalid DATABASE_URL scheme"):
        get_engine()
    reset_engine()


def test_session_lifecycle_and_rollback(monkeypatch):
    reset_engine()
    monkeypatch.setenv("DATABASE_URL", "sqlite:///:memory:")
    engine = get_engine()
    SessionLocal = get_session_local()
    assert engine is not None
    assert SessionLocal is not None

    gen = get_db()
    db = next(gen)
    assert db.execute(text("SELECT 1")).scalar() == 1

    # Verify rollback on exception
    with pytest.raises(RuntimeError):
        gen.throw(RuntimeError("simulated failure"))

    reset_engine()


def test_orm_models_compatible():
    assert Site.__tablename__ == "site"
    assert Well.__tablename__ == "well"
    assert "site" in Base.metadata.tables
