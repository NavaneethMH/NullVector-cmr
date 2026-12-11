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
