import hmac
import os
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.auth.supabase_auth import require_role
from app.db.readonly import is_read_only, require_writable
from app.db.session import get_db
from app.ingestion.pipeline import create_job, get_jobs, get_last_refresh
from app.ingestion import runner
from app.ingestion.stac_ingest import check_ingestion_credentials
import json as _json
import urllib.request
import urllib.parse
from app.data_access import load_sites, load_meta


router = APIRouter(tags=["live"])

_WS_CLIENTS: List[WebSocket] = []


async def _broadcast(payload: dict):
    dead = []
    for ws in _WS_CLIENTS:
        try:
            await ws.send_json(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        if ws in _WS_CLIENTS:
            _WS_CLIENTS.remove(ws)


class TriggerRequest(BaseModel):
    source: str = "sentinel-2-l2a"
    region: str = "mine-1"
    dataset: str = "ndvi"
    acquisition_date: str = "2024-02-10"


@router.get("/api/live/jobs")
def list_live_jobs():
    # Graceful fallback when DB is not running (demo/local mode).
    try:
        from app.db.session import SessionLocal
        db = SessionLocal()
        try:
            return {
                "last_refresh": get_last_refresh(db),
                "credentials": check_ingestion_credentials(),
                "jobs": get_jobs(db),
                "read_only": is_read_only(),
            }
        finally:
            db.close()
    except Exception:
        return {
            "last_refresh": None,
            "credentials": check_ingestion_credentials(),
            "jobs": [],
            "read_only": True,
            "db_available": False,
            "note": "Database not connected; showing file-based real data mode."
        }


@router.post("/api/live/trigger")
async def trigger_ingestion(
    req: TriggerRequest,
    _writable: None = Depends(require_writable),
    _user: dict = Depends(require_role("researcher", "agency", "admin")),
    db: Session = Depends(get_db),
):
    try:
        job = create_job(db, req.source, req.region, req.dataset, req.acquisition_date)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    await _broadcast({"event": "job_update", "job": job})
    # Hand the job to a real runner; it becomes COMPLETED only when the work succeeds
    started = runner.start(db, job)
    await _broadcast({"event": "job_update", "job": started})
    return started


class JobResult(BaseModel):
    status: str
    error: Optional[str] = None


@router.post("/api/live/jobs/{job_id}/result")
async def job_result(
    job_id: str,
    body: JobResult,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    """The refresh workflow reports here when it finishes, proving itself with a shared secret."""
    secret = os.getenv("INGESTION_CALLBACK_SECRET", "").strip()
    given = (authorization or "").removeprefix("Bearer ").strip()
    if not secret or not hmac.compare_digest(given, secret):
        raise HTTPException(status_code=401, detail="Not allowed to report job results.")
    if body.status not in ("COMPLETED", "FAILED"):
        raise HTTPException(status_code=400, detail="status must be COMPLETED or FAILED.")
    try:
        job = runner.record_result(db, job_id, body.status, body.error)
    except KeyError:
        raise HTTPException(status_code=404, detail="Job not found.")
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))
    await _broadcast({"event": "job_update", "job": job})
    return job


@router.websocket("/ws/live/status")
async def websocket_status(websocket: WebSocket):
    await websocket.accept()
    _WS_CLIENTS.append(websocket)
    try:
        # The socket only pushes changes. Clients load the current job list from
        # GET /api/live/jobs, so the socket still works when no database is set up.
        await websocket.send_json({"event": "connected", "last_refresh": None, "jobs": []})
        while True:
            # Clients send "ping" every so often; answering lets them spot a dead connection
            text = await websocket.receive_text()
            if text == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        if websocket in _WS_CLIENTS:
            _WS_CLIENTS.remove(websocket)


@router.get("/api/live/realtime")
def realtime_conditions(site: str = "methane-1"):
    """Real-time weather/air conditions from Open-Meteo (public, no API key)."""
    sites = {s.id: s for s in load_sites()}
    s = sites.get(site)
    if not s:
        raise HTTPException(status_code=404, detail=f"Site '{site}' not found")
    lat, lon = s.lat, s.lon
    params = urllib.parse.urlencode({
        "latitude": lat,
        "longitude": lon,
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,cloud_cover,pressure_msl",
        "hourly": "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,uv_index",
        "past_days": 1,
        "forecast_days": 1,
        "timezone": "Asia/Kolkata",
    })
    url = f"https://api.open-meteo.com/v1/forecast?{params}"
    aq_url = f"https://air-quality-api.open-meteo.com/v1/air-quality?{urllib.parse.urlencode({'latitude':lat,'longitude':lon,'current':'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,uv_index,aerosol_optical_depth,dust','hourly':'pm2_5,pm10,carbon_monoxide,nitrogen_dioxide','past_days':1,'forecast_days':1,'timezone':'Asia/Kolkata'})}"
    def fetch_json(u):
        req = urllib.request.Request(u, headers={"User-Agent":"TerraSentinel/0.1"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return _json.loads(r.read().decode('utf-8'))
    try:
        weather = fetch_json(url)
    except Exception as e:
        weather = {"error": str(e)}
    try:
        air = fetch_json(aq_url)
    except Exception as e:
        air = {"error": str(e)}

    # pick latest non-null hourly air values as a "real-time" snapshot
    def latest_hourly(obj, key):
        hourly = (obj or {}).get('hourly') or {}
        times = hourly.get('time') or []
        vals = hourly.get(key) or []
        for t, v in reversed(list(zip(times, vals))):
            if v is not None:
                return {"time": t, "value": v}
        return None

    air_current = (air or {}).get('current') or {}
    weather_current = (weather or {}).get('current') or {}
    return {
        "site": site,
        "name": s.name,
        "lat": lat,
        "lon": lon,
        "source": {
            "weather": "Open-Meteo Forecast API (real-time)",
            "air_quality": "Open-Meteo Air Quality API (real-time, CAMS/real-world model)",
            "note": "Real-time model data for site coordinates; use for situational awareness, not regulatory compliance."
        },
        "observed_at": (weather_current.get('time') or air_current.get('time')),
        "weather": weather_current,
        "air_quality": {
            "current": air_current,
            "latest_pm2_5": latest_hourly(air, 'pm2_5'),
            "latest_pm10": latest_hourly(air, 'pm10'),
            "latest_no2": latest_hourly(air, 'nitrogen_dioxide'),
            "latest_ozone": latest_hourly(air, 'ozone'),
        },
        "evidence": {"class": "REAL_TIME", "source": "Open-Meteo (live)"}
    }
