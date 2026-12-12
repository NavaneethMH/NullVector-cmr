"""Human labelling of MineRegen land-cover points.

The protocol (docs/MINEREGEN-DATASET-READINESS.md):
- Labellers never see the candidate class, so WorldCover cannot sway them.
- Each point needs two different people. It counts as verified only when they agree.
- "unsure" is allowed and never counts as a class.
- Training needs at least 50 verified points per class in each of train, validation and test.
"""
import csv
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.supabase_auth import optional_user, require_role
from app.db.models import LandcoverLabel
from app.db.readonly import require_writable
from app.db.session import get_db
from app.ml.mineregen_training import CLASSES, MIN_PER_CLASS_PER_SPLIT, SPLITS, verified_labels

router = APIRouter(prefix="/api/mineregen/labelling", tags=["mineregen-labelling"])
CANDIDATES = Path(__file__).resolve().parents[2] / "data" / "mineregen" / "label_candidates.csv"
LABELS = set(CLASSES) | {"unsure"}
LABELLERS = ("researcher", "agency", "admin")


@lru_cache(maxsize=1)
def candidates() -> List[Dict]:
    with CANDIDATES.open() as f:
        return [{"point_id": r["point_id"], "lat": float(r["lat"]), "lon": float(r["lon"]), "split": r["split"]}
                for r in csv.DictReader(f)]


def _by_id() -> Dict[str, Dict]:
    return {c["point_id"]: c for c in candidates()}


class LabelIn(BaseModel):
    label: str
    imagery: Optional[str] = None
    notes: Optional[str] = None


@router.get("/next")
def next_point(
    user: Optional[dict] = Depends(optional_user),
    db: Session = Depends(get_db),
):
    """The next point this person has not labelled, preferring points that already have one label.

    Anyone may look (the point's class stays hidden); only signed-in labellers can save.
    """
    counts = Counter(pid for (pid,) in db.query(LandcoverLabel.point_id).all())
    mine = set()
    if user is not None:
        mine = {pid for (pid,) in db.query(LandcoverLabel.point_id).filter(LandcoverLabel.labeller_sub == user["sub"]).all()}
    open_points = [c for c in candidates() if c["point_id"] not in mine and counts[c["point_id"]] < 2]
    if not open_points:
        raise HTTPException(status_code=404, detail="Nothing left for you to label.")
    # Finishing half-done points first turns labels into verified points sooner
    best = max(open_points, key=lambda c: counts[c["point_id"]])
    return {"point_id": best["point_id"], "lat": best["lat"], "lon": best["lon"], "labels_so_far": counts[best["point_id"]]}


@router.post("/{point_id}")
def add_label(
    point_id: str,
    body: LabelIn,
    _writable: None = Depends(require_writable),
    user: dict = Depends(require_role(*LABELLERS)),
    db: Session = Depends(get_db),
):
    if point_id not in _by_id():
        raise HTTPException(status_code=404, detail="Unknown point.")
    if body.label not in LABELS:
        raise HTTPException(status_code=400, detail=f"Label must be one of: {', '.join(sorted(LABELS))}.")
    row = LandcoverLabel(point_id=point_id, label=body.label, labeller_sub=user["sub"], labeller_role=user["role"],
                         imagery=(body.imagery or "")[:200] or None, notes=(body.notes or "")[:500] or None)
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="You have already labelled this point.")
    return {"point_id": point_id, "label": body.label}


@router.get("/progress")
def progress(db: Session = Depends(get_db)):
    """How many points are verified per class and split, and whether training may start."""
    rows = [(r.point_id, r.labeller_sub, r.label) for r in db.query(LandcoverLabel).all()]
    verified, disagreements = verified_labels(rows)
    split_of = {c["point_id"]: c["split"] for c in candidates()}
    table = {s: {c: 0 for c in CLASSES} for s in SPLITS}
    for pid, cls in verified.items():
        if pid in split_of:
            table[split_of[pid]][cls] += 1
    labelled_points = len({pid for pid, _, _ in rows})
    return {
        "candidates": len(candidates()),
        "points_with_any_label": labelled_points,
        "verified": table,
        "disagreements": disagreements,
        "needed_per_class_per_split": MIN_PER_CLASS_PER_SPLIT,
        "ready_to_train": all(table[s][c] >= MIN_PER_CLASS_PER_SPLIT for s in SPLITS for c in CLASSES),
    }
