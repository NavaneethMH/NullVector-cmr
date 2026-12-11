"""Pytest fixtures.

Tests run against a real PostgreSQL/PostGIS test database because the ORM
uses PostGIS geometry and JSONB columns. If PostgreSQL is unavailable the
database-backed tests are skipped.
"""

import os
import sys

import pytest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ROOT_DIR = os.path.abspath(os.path.join(BACKEND_DIR, ".."))
sys.path.insert(0, BACKEND_DIR)

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg2://postgres:@localhost:5432/terrasentinel_test"
)
# Must be set BEFORE importing the application.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL

try:  # pragma: no cover - environment dependent
    import psycopg2
    from sqlalchemy.engine import make_url

    _url = make_url(TEST_DATABASE_URL)
    _dbname = _url.database or "terrasentinel_test"
    _admin = psycopg2.connect(
        host=_url.host or "localhost",
        port=_url.port or 5432,
        user=_url.username or "postgres",
        password=_url.password or "",
        dbname="postgres",
    )
    _admin.autocommit = True
    with _admin.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (_dbname,))
        if not cur.fetchone():
            cur.execute(f'CREATE DATABASE "{_dbname}"')
    _admin.close()
    POSTGRES_AVAILABLE = True
except Exception:  # pragma: no cover
    POSTGRES_AVAILABLE = False

pytestmark = pytest.mark.skipif(not POSTGRES_AVAILABLE, reason="PostgreSQL not available")


@pytest.fixture(scope="session")
def engine():
    if not POSTGRES_AVAILABLE:  # pragma: no cover
        pytest.skip("PostgreSQL not available")
    from sqlalchemy import create_engine, text

    eng = create_engine(TEST_DATABASE_URL)
    with eng.connect() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
        conn.commit()
    from app.database.base import Base
    import app.models  # noqa: F401

    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    return eng


@pytest.fixture(scope="session")
def seeded(engine):
    from sqlalchemy.orm import sessionmaker

    from app.services.seed_service import seed_demo_data

    Session = sessionmaker(bind=engine)
    db = Session()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    return True


@pytest.fixture(scope="session")
def client(engine, seeded):
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import sessionmaker

    from app.database.session import get_db
    from app.main import app

    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()