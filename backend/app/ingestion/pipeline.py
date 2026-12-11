from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid

_JOBS: List[Dict[str, Any]] = []
_COMPLETED_KEYS: set[str] = set()


def get_jobs() -> List[Dict[str, Any]]:
    return list(reversed(_JOBS[-20:]))


def get_last_refresh() -> Optional[str]:
    for job in reversed(_JOBS):
        if job["status"] == "COMPLETED":
            return job["updated_at"]
    return None


def create_job(source: str, region: str, dataset: str, acquisition_date: str, max_retries: int = 2) -> Dict[str, Any]:
    dedup_key = f"{source}:{region}:{dataset}:{acquisition_date}"
    if dedup_key in _COMPLETED_KEYS:
        raise ValueError(f"Dataset '{dedup_key}' already ingested (duplicate prevented).")

    for j in _JOBS:
        if j["dedup_key"] == dedup_key and j["status"] in ("PENDING", "RUNNING"):
            raise ValueError(f"Job for '{dedup_key}' is already {j['status']}.")

    now = datetime.now(timezone.utc).isoformat()
    job = {
        "job_id": f"JOB-{uuid.uuid4().hex[:8]}",
        "dedup_key": dedup_key,
        "source": source,
        "region": region,
        "dataset": dataset,
        "acquisition_date": acquisition_date,
        "status": "PENDING",
        "retries": 0,
        "max_retries": max_retries,
        "error": None,
        "created_at": now,
        "updated_at": now,
    }
    _JOBS.append(job)
    return job


def update_job_status(job_id: str, status: str, error: Optional[str] = None) -> Dict[str, Any]:
    for j in _JOBS:
        if j["job_id"] == job_id:
            j["status"] = status
            j["error"] = error
            j["updated_at"] = datetime.now(timezone.utc).isoformat()
            if status == "COMPLETED":
                _COMPLETED_KEYS.add(j["dedup_key"])
            return j
    raise KeyError(f"Job '{job_id}' not found.")
