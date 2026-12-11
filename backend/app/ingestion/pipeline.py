from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.db.models import IngestionJob


def _job_to_dict(j: IngestionJob) -> Dict[str, Any]:
    return {
        "job_id": j.job_id,
        "dedup_key": j.dedup_key,
        "source": j.source,
        "region": j.region,
        "dataset": j.dataset,
        "acquisition_date": j.acquisition_date,
        "status": j.status,
        "retries": j.retries,
        "max_retries": j.max_retries,
        "error": j.error,
        "created_at": j.created_at.isoformat() if j.created_at else None,
        "updated_at": j.updated_at.isoformat() if j.updated_at else None,
    }


def get_jobs(db: Session) -> List[Dict[str, Any]]:
    rows = db.query(IngestionJob).order_by(IngestionJob.created_at.desc()).limit(20).all()
    return [_job_to_dict(r) for r in rows]


def get_last_refresh(db: Session) -> Optional[str]:
    row = (
        db.query(IngestionJob)
        .filter(IngestionJob.status == "COMPLETED")
        .order_by(IngestionJob.updated_at.desc())
        .first()
    )
    return row.updated_at.isoformat() if row and row.updated_at else None


def create_job(
    db: Session,
    source: str,
    region: str,
    dataset: str,
    acquisition_date: str,
    max_retries: int = 2,
) -> Dict[str, Any]:
    dedup_key = f"{source}:{region}:{dataset}:{acquisition_date}"
    existing = db.query(IngestionJob).filter(IngestionJob.dedup_key == dedup_key).first()
    if existing:
        raise ValueError(f"Dataset '{dedup_key}' already exists (status: {existing.status}).")

    now = datetime.now(timezone.utc)
    job = IngestionJob(
        job_id=f"JOB-{uuid.uuid4().hex[:8]}",
        dedup_key=dedup_key,
        source=source,
        region=region,
        dataset=dataset,
        acquisition_date=acquisition_date,
        status="PENDING",
        retries=0,
        max_retries=max_retries,
        error=None,
        created_at=now,
        updated_at=now,
    )
    db.add(job)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ValueError(f"Concurrent duplicate job for '{dedup_key}' prevented.")
    return _job_to_dict(job)


def update_job_status(db: Session, job_id: str, status: str, error: Optional[str] = None) -> Dict[str, Any]:
    job = db.query(IngestionJob).filter(IngestionJob.job_id == job_id).first()
    if not job:
        raise KeyError(f"Job '{job_id}' not found.")
    job.status = status
    job.error = error
    job.updated_at = datetime.now(timezone.utc)
    db.flush()
    return _job_to_dict(job)
