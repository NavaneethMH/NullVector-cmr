"""Human labelling of MineRegen points: blind, two independent people, agreement required."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import supabase_auth
from app.db.models import Base, LandcoverLabel
from app.db.session import get_db
from app.main import app
from app.routes import labelling


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine, tables=[LandcoverLabel.__table__])
    Session = sessionmaker(bind=engine)

    def _db():
        db = Session()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    monkeypatch.delenv("PUBLIC_READ_ONLY", raising=False)
    app.dependency_overrides[get_db] = _db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def as_user(sub, role="researcher"):
    user = {"sub": sub, "role": role, "auth_mode": "supabase"}
    app.dependency_overrides[supabase_auth.verify_supabase_token] = lambda: user
    app.dependency_overrides[supabase_auth.optional_user] = lambda: user


def test_the_next_point_hides_the_candidate_class(client):
    as_user("alice")
    p = client.get("/api/mineregen/labelling/next").json()
    assert {"point_id", "lat", "lon"} <= set(p)
    assert not any("class" in k or "worldcover" in k for k in p), p


def test_a_person_never_gets_a_point_they_already_labelled(client):
    as_user("alice")
    first = client.get("/api/mineregen/labelling/next").json()
    assert client.post(f"/api/mineregen/labelling/{first['point_id']}", json={"label": "water"}).status_code == 200
    assert client.get("/api/mineregen/labelling/next").json()["point_id"] != first["point_id"]
    again = client.post(f"/api/mineregen/labelling/{first['point_id']}", json={"label": "cropland"})
    assert again.status_code == 409


def test_bad_labels_and_citizens_are_refused(client):
    as_user("bob", role="citizen")
    p = labelling.candidates()[0]["point_id"]
    assert client.post(f"/api/mineregen/labelling/{p}", json={"label": "water"}).status_code == 403
    as_user("alice")
    assert client.post(f"/api/mineregen/labelling/{p}", json={"label": "lava"}).status_code == 400
    assert client.post("/api/mineregen/labelling/NOT-A-POINT", json={"label": "water"}).status_code == 404


def test_only_two_agreeing_people_make_a_point_verified(client):
    pts = [c["point_id"] for c in labelling.candidates()[:3]]
    as_user("alice")
    for p in pts:
        client.post(f"/api/mineregen/labelling/{p}", json={"label": "water"})
    as_user("bob")
    client.post(f"/api/mineregen/labelling/{pts[0]}", json={"label": "water"})      # agrees
    client.post(f"/api/mineregen/labelling/{pts[1]}", json={"label": "cropland"})   # disagrees
    client.post(f"/api/mineregen/labelling/{pts[2]}", json={"label": "unsure"})     # cannot tell
    prog = client.get("/api/mineregen/labelling/progress").json()
    split = labelling.candidates()[0]["split"]
    assert prog["verified"][split]["water"] == 1
    assert prog["disagreements"] == 1
    assert prog["ready_to_train"] is False
    assert prog["needed_per_class_per_split"] == 50


def test_training_is_refused_until_every_class_is_ready(client):
    from app.analysis.landcover_rf import TrainingBlocked
    from app.ml.mineregen_training import check_readiness
    with pytest.raises(TrainingBlocked) as exc:
        check_readiness({"train": {"water": 60}, "validation": {"water": 10}, "test": {}})
    assert "validation" in str(exc.value)


@pytest.fixture(autouse=True)
def _reset_user():
    yield
    app.dependency_overrides.pop(supabase_auth.verify_supabase_token, None)
    app.dependency_overrides.pop(supabase_auth.optional_user, None)


def test_with_accounts_on_anyone_can_view_points_but_only_researchers_save(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    app.dependency_overrides.pop(supabase_auth.verify_supabase_token, None)
    app.dependency_overrides.pop(supabase_auth.optional_user, None)
    r = client.get("/api/mineregen/labelling/next")  # no token: a demo visitor
    assert r.status_code == 200 and "point_id" in r.json()
    assert client.post(f"/api/mineregen/labelling/{r.json()['point_id']}", json={"label": "water"}).status_code == 401
