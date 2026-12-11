from typing import List
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.auth.supabase_auth import verify_supabase_token
from app.db.readonly import is_read_only, require_writable
from app.db.session import get_db
from app.ingestion.pipeline import create_job, get_jobs, get_last_refresh, update_job_status
from app.ingestion.stac_ingest import check_ingestion_credentials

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
def list_live_jobs(db: Session = Depends(get_db)):
    return {
        "last_refresh": get_last_refresh(db),
        "credentials": check_ingestion_credentials(),
        "jobs": get_jobs(db),
        "read_only": is_read_only(),
    }


@router.post("/api/live/trigger")
async def trigger_ingestion(
    req: TriggerRequest,
    _writable: None = Depends(require_writable),
    _user: dict = Depends(verify_supabase_token),
    db: Session = Depends(get_db),
):
    try:
        job = create_job(db, req.source, req.region, req.dataset, req.acquisition_date)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    await _broadcast({"event": "job_update", "job": job})

    creds = check_ingestion_credentials()
    if not creds["copernicus_configured"]:
        failed = update_job_status(
            db,
            job["job_id"],
            "FAILED",
            error="External Copernicus/GEE credentials not configured (PENDING).",
        )
        await _broadcast({"event": "job_update", "job": failed})
        return failed

    completed = update_job_status(db, job["job_id"], "COMPLETED")
    await _broadcast({"event": "job_update", "job": completed})
    return completed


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
