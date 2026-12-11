"""Runs a data-refresh job for real, and reports COMPLETED only when the work succeeds.

INGESTION_RUNNER chooses where the work happens:
- "github": starts the "Refresh satellite data" GitHub Actions workflow, passing the job id.
  The workflow reports back to POST /api/live/jobs/{id}/result with INGESTION_CALLBACK_SECRET.
  Use this on hosts that cannot run long jobs or write files (such as Vercel).
- "local": runs the same fetch and training scripts on this server, in a background thread.
- not set: the job is marked FAILED, saying no runner is set up. Nothing is pretended.

A failed attempt is retried until the job's max_retries is reached, then marked FAILED with the reason.
"""
import os
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import requests

from app.db.models import IngestionJob
from app.db.session import get_session_local
from app.ingestion.pipeline import _job_to_dict, update_job_status

BACKEND = Path(__file__).resolve().parents[2]
WORKFLOW = "refresh-satellite-data.yml"
LOCAL_TIMEOUT_S = 2 * 60 * 60
NO_RUNNER = (
    "No refresh runner is set up on this copy, so no data was fetched. "
    "Set INGESTION_RUNNER to 'github' or 'local'."
)

# Tests point this at their own database; otherwise the app's session factory is used
SessionFactory: Optional[Callable] = None


def _session():
    return (SessionFactory or get_session_local())()


def runner_kind() -> str:
    return os.getenv("INGESTION_RUNNER", "").strip().lower()


def local_commands() -> List[List[str]]:
    scripts = BACKEND / "scripts" / "live_data"
    return [
        [sys.executable, str(scripts / "fetch_mine_ndvi.py")],
        [sys.executable, str(scripts / "fetch_landfill_methane.py")],
        [sys.executable, str(scripts / "train_forecasts.py")],
    ]


def start(db, job: Dict[str, Any]) -> Dict[str, Any]:
    """Hand a new job to the configured runner. Returns the job as it now stands."""
    kind = runner_kind()
    if kind == "local":
        running = update_job_status(db, job["job_id"], "RUNNING")
        db.commit()  # the worker thread reads this row from its own session
        threading.Thread(target=_run_local, args=(job["job_id"],), daemon=True).start()
        return running
    if kind == "github":
        return _dispatch(db, job["job_id"])
    return update_job_status(db, job["job_id"], "FAILED", error=NO_RUNNER)


# ---------- GitHub Actions ----------
def _dispatch(db, job_id: str) -> Dict[str, Any]:
    token = os.getenv("GITHUB_DISPATCH_TOKEN", "").strip()
    repo = os.getenv("GITHUB_REPOSITORY", "NavaneethMH/NullVector-cmr").strip()
    ref = os.getenv("GITHUB_DISPATCH_REF", "main").strip()
    if not token:
        return update_job_status(db, job_id, "FAILED", error="INGESTION_RUNNER is 'github' but GITHUB_DISPATCH_TOKEN is not set.")
    try:
        r = requests.post(
            f"https://api.github.com/repos/{repo}/actions/workflows/{WORKFLOW}/dispatches",
            json={"ref": ref, "inputs": {"job_id": job_id}},
            headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"},
            timeout=20,
        )
    except requests.RequestException as exc:
        return update_job_status(db, job_id, "FAILED", error=f"Could not reach GitHub: {exc}")
    if r.status_code != 204:
        return update_job_status(db, job_id, "FAILED", error=f"GitHub refused to start the refresh ({r.status_code}): {r.text[:200]}")
    return update_job_status(db, job_id, "RUNNING")


def record_result(db, job_id: str, status: str, error: Optional[str] = None) -> Dict[str, Any]:
    """Called by the workflow when it finishes. A failure is retried while retries remain."""
    job = db.query(IngestionJob).filter(IngestionJob.job_id == job_id).first()
    if not job:
        raise KeyError(job_id)
    if job.status != "RUNNING":
        raise ValueError(f"Job is {job.status}, not RUNNING.")
    if status == "COMPLETED":
        return update_job_status(db, job_id, "COMPLETED")
    if job.retries < job.max_retries:
        job.retries += 1
        db.flush()
        return _dispatch(db, job_id)  # RUNNING again, or FAILED if it could not be resent
    return update_job_status(db, job_id, "FAILED", error=error or "The refresh failed.")


# ---------- this server ----------
def _run_local(job_id: str) -> None:
    db = _session()
    try:
        job = db.query(IngestionJob).filter(IngestionJob.job_id == job_id).first()
        last_error = ""
        for attempt in range(job.max_retries + 1):
            ok, last_error = _run_commands()
            if ok:
                update_job_status(db, job_id, "COMPLETED")
                db.commit()
                return
            if attempt < job.max_retries:
                job.retries += 1
                db.commit()
        update_job_status(db, job_id, "FAILED", error=last_error)
        db.commit()
    finally:
        db.close()


def _run_commands() -> tuple:
    for cmd in local_commands():
        try:
            p = subprocess.run(cmd, cwd=BACKEND, capture_output=True, text=True, timeout=LOCAL_TIMEOUT_S)
        except subprocess.TimeoutExpired:
            return False, f"{Path(cmd[-1]).name} took longer than {LOCAL_TIMEOUT_S // 60} minutes."
        if p.returncode != 0:
            tail = (p.stderr or p.stdout).strip().splitlines()[-3:]
            return False, f"{Path(cmd[-1]).name} failed: " + " | ".join(tail)[:400]
    return True, ""


__all__ = ["start", "record_result", "runner_kind", "local_commands", "_job_to_dict"]
