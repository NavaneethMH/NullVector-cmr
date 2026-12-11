"""Tests for HTTP middleware: tracing, security headers and API-key protection."""

from app.core.config import settings


def test_security_headers_present(client):
    resp = client.get("/api/v1/health")
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"
    assert resp.headers["Referrer-Policy"] == "no-referrer"
    assert "geolocation=()" in resp.headers["Permissions-Policy"]


def test_request_id_is_generated_and_echoed(client):
    resp = client.get("/api/v1/health")
    assert resp.headers.get("X-Request-ID")
    assert float(resp.headers["X-Response-Time-ms"]) >= 0

    resp2 = client.get("/api/v1/health", headers={"X-Request-ID": "audit-123"})
    assert resp2.headers["X-Request-ID"] == "audit-123"


def test_api_key_disabled_by_default(client):
    # Demo mode: mutating requests are allowed without a key.
    assert settings.api_key == ""
    resp = client.post("/api/v1/sites", json={"name": "No-key Site", "module": "aqua"})
    assert resp.status_code == 201
    client.delete(f"/api/v1/sites/{resp.json()['id']}")


def test_api_key_protects_mutations_when_enabled(client, monkeypatch):
    monkeypatch.setattr(settings, "api_key", "audit-secret")

    # GET stays open.
    assert client.get("/api/v1/sites").status_code == 200

    # Mutation without key is rejected.
    resp = client.post("/api/v1/sites", json={"name": "Protected Site", "module": "mine"})
    assert resp.status_code == 401
    assert "API key" in resp.json()["detail"]

    # Wrong key rejected, correct key accepted.
    bad = client.post("/api/v1/sites", json={"name": "Protected Site", "module": "mine"},
                      headers={"X-API-Key": "wrong"})
    assert bad.status_code == 401

    good = client.post("/api/v1/sites", json={"name": "Protected Site", "module": "mine"},
                       headers={"X-API-Key": "audit-secret"})
    assert good.status_code == 201
    client.delete(f"/api/v1/sites/{good.json()['id']}", headers={"X-API-Key": "audit-secret"})