import datetime as dt
import json
from fastapi.testclient import TestClient
from app.main import app


def _write(tmp_path, site, latest):
    live = tmp_path / "live"
    live.mkdir(exist_ok=True)
    (live / f"forecast_{site}.json").write_text(json.dumps({
        "site": site, "title": "t", "unit": "NDVI", "latest_observation": latest,
        "data_age_days": 0, "stale": False, "history": [], "forecast": [], "benchmark": {}, "limitations": [],
    }))


def test_freshness_is_worked_out_when_asked(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    recent = (dt.date.today() - dt.timedelta(days=10)).isoformat()
    old = (dt.date.today() - dt.timedelta(days=200)).isoformat()
    _write(tmp_path, "fresh", recent)
    _write(tmp_path, "old", old)
    c = TestClient(app)
    fresh = c.get("/api/forecasts/fresh").json()
    assert fresh["data_age_days"] == 10 and fresh["stale"] is False
    # The file says stale=False, but the data is over six months old: the API must say so
    assert c.get("/api/forecasts/old").json()["stale"] is True
    listed = {f["site"]: f["stale"] for f in c.get("/api/forecasts").json()["forecasts"]}
    assert listed == {"fresh": False, "old": True}


def test_unknown_and_bad_sites(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    c = TestClient(app)
    assert c.get("/api/forecasts/nope").status_code == 404
    assert c.get("/api/forecasts/..%2Fsecrets").status_code in (400, 404)
    assert c.get("/api/forecasts/a.b").status_code == 400


def test_committed_forecasts_are_valid():
    """The forecast files shipped in data/live must load and be internally consistent."""
    c = TestClient(app)
    for item in c.get("/api/forecasts").json()["forecasts"]:
        d = c.get(f"/api/forecasts/{item['site']}").json()
        # Either six months with ranges, or withheld with a stated reason (the model failed its test)
        if d["forecast"]:
            assert len(d["forecast"]) == 6 and not d.get("forecast_withheld")
            assert all(f["low"] <= f["value"] <= f["high"] for f in d["forecast"])
        else:
            assert d["forecast_withheld"]
        assert d["benchmark"]["chosen"] in {m["name"] for m in d["benchmark"]["models"]}
