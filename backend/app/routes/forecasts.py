import datetime as dt
import json
import os
from pathlib import Path
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/forecasts", tags=["forecasts"])

STALE_DAYS = 183  # about 6 months


def _live_dir() -> Path:
    base = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parents[2] / "data"))
    return base / "live"


def _load(site: str) -> dict:
    path = _live_dir() / f"forecast_{site}.json"
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"No forecast for '{site}'.")
    data = json.loads(path.read_text())
    # The file is written when the data is fetched; work out its age now, so old data is
    # flagged even if nobody has refreshed it
    age = (dt.date.today() - dt.date.fromisoformat(data["latest_observation"])).days
    data["data_age_days"] = age
    data["stale"] = age > STALE_DAYS
    return data


@router.get("")
def list_forecasts():
    out = []
    for path in sorted(_live_dir().glob("forecast_*.json")):
        d = _load(path.stem.removeprefix("forecast_"))
        out.append({k: d[k] for k in ("site", "title", "unit", "latest_observation", "data_age_days", "stale")})
    return {"forecasts": out}


@router.get("/{site}")
def get_forecast(site: str):
    if not site.replace("-", "").isalnum():
        raise HTTPException(status_code=400, detail="Invalid site id.")
    return _load(site)
