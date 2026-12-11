import io
from fastapi.testclient import TestClient
from PIL import Image
from app.main import app

client = TestClient(app)


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), color=(34, 139, 34)).save(buf, format="PNG")
    return buf.getvalue()


def test_terrascan_rejects_corrupted_image():
    res = client.post(
        "/api/terrascan/screen",
        files={"file": ("fake.jpg", b"not-an-image", "image/jpeg")},
        data={"lat": "12.97", "lon": "77.59", "location_confirmed": "true"},
    )
    assert res.status_code == 400


def test_terrascan_accepts_valid_png():
    res = client.post(
        "/api/terrascan/screen",
        files={"file": ("field.png", _make_png_bytes(), "image/png")},
        data={"lat": "12.9716", "lon": "77.5946", "location_confirmed": "true"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["image_format"] == "PNG"
    assert body["evidence"]["class"] == "DERIVED"
