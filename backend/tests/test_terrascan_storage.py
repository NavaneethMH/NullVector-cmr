"""TerraScan keeps photos only where storage is really set up, records who sent them, and keeps them private.

The storage service (Supabase Storage) is mocked here: no real project is connected in tests.
"""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import supabase_auth
from app.db.models import Base, TerraScanSubmission
from app.db.session import get_db, get_optional_db
from app.main import app
from app.routes import terrascan

PHOTO = (Path(__file__).resolve().parents[2] / "frontend" / "e2e" / "fixtures" / "ballari-site-photo.jpg").read_bytes()


@pytest.fixture()
def client(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine, tables=[TerraScanSubmission.__table__])
    Session = sessionmaker(bind=engine)

    def _db():
        db = Session()
        try:
            yield db
            db.commit()
        finally:
            db.close()

    for k in ("PUBLIC_READ_ONLY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_STORAGE_BUCKET"):
        monkeypatch.delenv(k, raising=False)
    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_optional_db] = _db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def as_user(sub):
    user = {"sub": sub, "role": "citizen", "auth_mode": "supabase"}
    app.dependency_overrides[supabase_auth.verify_supabase_token] = lambda: user
    app.dependency_overrides[supabase_auth.optional_user] = lambda: user


def screen(client, lat="15.17", lon="76.67"):
    return client.post("/api/terrascan/screen", files={"file": ("site.jpg", PHOTO, "image/jpeg")},
                       data={"lat": lat, "lon": lon, "location_confirmed": "true"})


def test_without_storage_the_result_says_the_photo_was_not_kept(client, monkeypatch):
    # The old check said "ready" whenever two settings existed; now only a real upload counts
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_STORAGE_BUCKET", "terrascan-uploads")
    as_user("alice")
    r = screen(client).json()
    assert r["photo_stored"] is False
    assert "not kept" in r["storage_note"]
    assert "storage_status" not in r


def test_with_storage_the_photo_is_uploaded_privately_under_the_owner(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.setenv("SUPABASE_STORAGE_BUCKET", "terrascan-uploads")
    uploads = []

    class Resp:
        status_code = 200
        text = "{}"

    def fake_post(url, data=None, headers=None, timeout=None):  # mocked Supabase Storage
        uploads.append((url, headers, len(data)))
        return Resp()

    monkeypatch.setattr(terrascan.requests, "post", fake_post)
    as_user("alice")
    r = screen(client).json()
    assert r["photo_stored"] is True
    url, headers, size = uploads[0]
    assert "/storage/v1/object/terrascan-uploads/alice/" in url and size == len(PHOTO)
    assert headers["Authorization"] == "Bearer service-key"


def test_people_only_see_their_own_submissions(client):
    as_user("alice")
    screen(client)
    as_user("bob")
    screen(client, lat="13.1", lon="77.65")
    mine = client.get("/api/terrascan/submissions").json()["submissions"]
    assert len(mine) == 1 and mine[0]["lat"] == 13.1
    as_user("alice")
    alices = client.get("/api/terrascan/submissions").json()["submissions"]
    assert len(alices) == 1 and alices[0]["lat"] == 15.17
    # Bob cannot open Alice's submission by guessing its id
    as_user("bob")
    assert client.get(f"/api/terrascan/submissions/{alices[0]['id']}").status_code == 404


def test_the_record_keeps_where_the_photo_says_it_was_taken(client):
    as_user("alice")
    screen(client, lat="12.97", lon="77.59")
    s = client.get("/api/terrascan/submissions").json()["submissions"][0]
    assert (s["exif_lat"], s["exif_lon"]) == (15.17, 76.67)
    assert s["nearest_site_id"]


@pytest.fixture(autouse=True)
def _reset_user():
    yield
    app.dependency_overrides.pop(supabase_auth.verify_supabase_token, None)
    app.dependency_overrides.pop(supabase_auth.optional_user, None)


def test_only_the_owner_gets_a_short_lived_photo_link(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-key")
    monkeypatch.setenv("SUPABASE_STORAGE_BUCKET", "terrascan-uploads")

    class Resp:
        def __init__(self, body):
            self.status_code, self._body, self.text = 200, body, ""

        def json(self):
            return self._body

        def raise_for_status(self):
            pass

    def fake_post(url, **kw):  # mocked Supabase Storage: upload, then sign
        return Resp({"signedURL": "/object/sign/terrascan-uploads/x.jpeg?token=abc"} if "/sign/" in url else {})

    monkeypatch.setattr(terrascan.requests, "post", fake_post)
    as_user("alice")
    sid = screen(client).json()["submission_id"]
    link = client.get(f"/api/terrascan/submissions/{sid}/photo").json()
    assert link["url"].startswith("https://example.supabase.co/storage/v1/object/sign/") and link["expires_in_seconds"] == 300
    as_user("bob")
    assert client.get(f"/api/terrascan/submissions/{sid}/photo").status_code == 404


def test_with_accounts_switched_on_a_visitor_can_still_screen_but_nothing_is_kept(client, monkeypatch):
    # Sign-in configured: demo visitors send no token
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    r = screen(client)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["submission_id"] is None and body["photo_stored"] is False
    assert "sign in" in body["storage_note"].lower()
