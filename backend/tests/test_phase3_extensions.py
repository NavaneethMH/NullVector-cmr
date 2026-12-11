import io
from fastapi.testclient import TestClient
from PIL import Image
from app.auth.supabase_auth import verify_supabase_token
from app.main import app

client = TestClient(app)


def _valid_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (2, 2), color=(0, 128, 0)).save(buf, format="PNG")
    return buf.getvalue()


def test_supabase_auth_local_fallback():
    user = verify_supabase_token(None)
    assert user["role"] in {"citizen", "researcher", "agency", "admin"}


def test_terrascan_requires_confirmation():
    res = client.post(
        "/api/terrascan/screen",
        files={"file": ("field.jpg", b"fakejpg", "image/jpeg")},
        data={"lat": "12.97", "lon": "77.59", "location_confirmed": "false"},
    )
    assert res.status_code == 400


def test_terrascan_valid_screen():
    res = client.post(
        "/api/terrascan/screen",
        files={"file": ("field.png", _valid_png(), "image/png")},
        data={"lat": "12.9716", "lon": "77.5946", "location_confirmed": "true"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["evidence"]["class"] == "DERIVED"
    assert body["nearest_site_context"]["site_id"] == "aqua-1"


def test_budget_analysis_breakdown():
    res = client.post(
        "/api/optimisation/allocate",
        json={"budget": 1000000, "weights": {"urgency": 0.4, "impact": 0.3, "confidence": 0.2, "feasibility": 0.1}},
    )
    assert res.status_code == 200
    body = res.json()
    assert "module_breakdown" in body
    assert "utilisation_pct" in body
