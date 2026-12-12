"""The 'check any place' report. Planetary Computer and the Sentinel-5P reader are faked here;
a real run against the services is done separately and noted in the validation report."""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.routes import place

client = TestClient(app)


def _scene(day, cloud=5.0, offset=-0.1, item="S2A_TEST"):
    return {"id": f"{item}_{day}", "properties": {"datetime": f"{day}T05:00:00Z", "eo:cloud_cover": cloud},
            "assets": {"B04": {"raster:bands": [{"offset": offset}]}, "B08": {"raster:bands": [{"offset": offset}]}}}


@pytest.fixture()
def fake_services(monkeypatch):
    today = dt.date.today()
    days = [(today - dt.timedelta(days=30 * k)).isoformat() for k in range(13)]
    expressions = []

    def search(lat, lon, start, end, max_cloud):
        return [_scene(d) for d in days if start <= d <= end]

    def box_stats(item_id, lat, lon, expression=None, categorical_asset=None):
        if categorical_asset:  # SCL classes: mostly vegetation (4), a little cloud (9)
            return {"histogram": [[950, 50], [4, 9]]}
        expressions.append(expression)
        return {"mean": 0.42}

    monkeypatch.setattr(place, "s2_search", search)
    monkeypatch.setattr(place, "box_stats", box_stats)
    monkeypatch.setattr(place, "methane_readings", lambda lat, lon, days: [])
    return expressions


def test_bad_coordinates_are_refused():
    assert client.get("/api/place", params={"lat": 120, "lon": 10}).status_code == 422
    assert client.get("/api/place", params={"lat": 10, "lon": 200}).status_code == 422


def test_the_report_has_imagery_vegetation_and_honest_gaps(fake_services):
    r = client.get("/api/place", params={"lat": 15.17, "lon": 76.67})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["imagery"]["tiles"].startswith("https://planetarycomputer.microsoft.com/api/data/v1/item/tiles/")
    veg = d["vegetation"]
    assert veg["evidence"] == "OBSERVED" and veg["recent"]["value"] == 0.42
    assert len(veg["series"]) >= 6
    # No clear Sentinel-5P readings: said plainly, not invented
    assert d["methane"]["available"] is False and d["methane"]["reason"]
    # Groundwater cannot be seen from space: always said, never a number
    assert d["groundwater"]["available"] is False and "satellite" in d["groundwater"]["reason"].lower()
    # No forecast for an arbitrary place
    assert d["future"]["available"] is False


def test_the_2022_brightness_offset_is_removed_before_ndvi(fake_services):
    client.get("/api/place", params={"lat": 15.17, "lon": 76.67})
    # Scenes say offset -0.1 (1000 in pixel units), so the expression must take it off both bands
    assert any("-2000" in e for e in fake_services), fake_services


def test_cloudy_boxes_are_left_out(monkeypatch, fake_services):
    monkeypatch.setattr(place, "box_stats", lambda item_id, lat, lon, expression=None, categorical_asset=None:
                        {"histogram": [[300, 700], [4, 9]]} if categorical_asset else {"mean": 0.9})
    d = client.get("/api/place", params={"lat": 15.17, "lon": 76.67}).json()
    assert d["vegetation"]["recent"] is None  # every box was 70 % cloud


def test_methane_with_readings_reports_the_local_excess(monkeypatch, fake_services):
    monkeypatch.setattr(place, "methane_readings", lambda lat, lon, days: [
        {"date": "2026-12-01", "site_ppb": 1960.0, "background_ppb": 1950.0},
        {"date": "2026-12-05", "site_ppb": 1972.0, "background_ppb": 1956.0},
    ])
    m = client.get("/api/place", params={"lat": 13.1, "lon": 77.65}).json()["methane"]
    assert m["available"] is True and m["days_with_a_reading"] == 2
    assert m["local_excess_ppb"] == pytest.approx(13.0)


def test_the_fast_parts_can_be_asked_for_without_waiting_for_methane(monkeypatch, fake_services):
    def must_not_run(*a):
        raise AssertionError("methane was read")
    monkeypatch.setattr(place, "methane_readings", must_not_run)
    d = client.get("/api/place", params={"lat": 15.17, "lon": 76.67, "parts": "imagery,vegetation"}).json()
    assert d["vegetation"]["recent"] and "methane" not in d
    # and methane on its own returns only methane (plus the location)
    monkeypatch.setattr(place, "methane_readings", lambda lat, lon, days: [])
    m = client.get("/api/place", params={"lat": 15.17, "lon": 76.67, "parts": "methane"}).json()
    assert set(m) >= {"methane", "location"} and "vegetation" not in m
