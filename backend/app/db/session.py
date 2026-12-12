import os
from typing import Generator, Optional
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

_engine: Optional[Engine] = None
_SessionLocal: Optional[sessionmaker] = None


def _validate_database_url(url: str) -> str:
    # Some hosts hand out postgres://, which SQLAlchemy no longer accepts
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    allowed = ("postgresql://", "postgresql+psycopg2://", "sqlite://")
    if not url.startswith(allowed):
        raise ValueError("Invalid DATABASE_URL scheme. Expected postgresql:// or postgresql+psycopg2://.")
    return url


def get_engine() -> Engine:
    global _engine
    if _engine is not None:
        return _engine

    raw_url = os.getenv("DATABASE_URL", "").strip()
    if not raw_url:
        raise RuntimeError("DATABASE_URL is not configured.")

    url = _validate_database_url(raw_url)
    if url.startswith("sqlite://"):
        _engine = create_engine(url, connect_args={"check_same_thread": False})
    elif os.getenv("VERCEL"):
        # Serverless: each instance is short-lived and many can run at once, so keep no
        # connections open between requests. The database's own pooler does the pooling.
        _engine = create_engine(url, poolclass=NullPool, pool_pre_ping=True)
    else:
        _engine = create_engine(
            url,
            pool_size=5,
            max_overflow=10,
            pool_pre_ping=True,
        )
    return _engine


def get_session_local() -> sessionmaker:
    global _SessionLocal
    if _SessionLocal is None:
        _SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=get_engine())
    return _SessionLocal


def reset_engine() -> None:
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _SessionLocal = None


def get_db() -> Generator[Session, None, None]:
    try:
        session_factory = get_session_local()
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    db = session_factory()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_optional_db() -> Generator[Optional[Session], None, None]:
    """Like get_db, but yields None when no database is set up, for features that work without one."""
    try:
        session_factory = get_session_local()
    except (RuntimeError, ValueError):
        yield None
        return
    db = session_factory()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
