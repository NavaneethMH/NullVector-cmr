import io
import math
import os
import uuid
from typing import Optional, Tuple
import requests
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from PIL import ExifTags, Image, UnidentifiedImageError
from sqlalchemy.orm import Session
from app.auth.supabase_auth import optional_user, verify_supabase_token
from app.data_access import load_sites
from app.db.models import TerraScanSubmission
from app.db.readonly import is_read_only
from app.db.session import get_optional_db

router = APIRouter(prefix="/api/terrascan", tags=["terrascan"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
CONTENT_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}


def _storage_settings():
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    bucket = os.getenv("SUPABASE_STORAGE_BUCKET", "").strip()
    return (url, key, bucket) if url and key and bucket else None


def store_photo(owner: str, submission_id: str, raw: bytes, fmt: str) -> Tuple[Optional[str], str]:
    """Upload to the private storage bucket. Returns (path or None, a note for the user)."""
    settings = _storage_settings()
    if not settings:
        return None, "Photo storage is not set up on this copy, so the photo was not kept after screening."
    url, key, bucket = settings
    path = f"{owner}/{submission_id}.{fmt.lower()}"
    try:
        r = requests.post(
            f"{url}/storage/v1/object/{bucket}/{path}",
            data=raw,
            headers={"Authorization": f"Bearer {key}", "apikey": key, "Content-Type": CONTENT_TYPES[fmt], "x-upsert": "false"},
            timeout=30,
        )
    except requests.RequestException:
        return None, "The photo could not be stored (storage did not answer), so it was not kept."
    if r.status_code not in (200, 201):
        return None, f"The photo could not be stored (storage said {r.status_code}), so it was not kept."
    return path, "The photo is stored privately; only you can open it."


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _dms_to_deg(dms, ref: str) -> float:
    deg = float(dms[0]) + float(dms[1]) / 60.0 + float(dms[2]) / 3600.0
    if ref in ("S", "W"):
        deg = -deg
    return round(deg, 6)


def extract_exif_gps(raw: bytes) -> Tuple[Optional[float], Optional[float]]:
    try:
        with Image.open(io.BytesIO(raw)) as img:
            exif = img.getexif()
            if not exif:
                return None, None
            gps_ifd = exif.get_ifd(ExifTags.IFD.GPSInfo)
            if not gps_ifd:
                return None, None
            lat_dms = gps_ifd.get(2)
            lat_ref = gps_ifd.get(1, "N")
            lon_dms = gps_ifd.get(4)
            lon_ref = gps_ifd.get(3, "E")
            if lat_dms and lon_dms:
                return _dms_to_deg(lat_dms, lat_ref), _dms_to_deg(lon_dms, lon_ref)
    except Exception:
        return None, None
    return None, None


@router.post("/screen")
async def screen_photo(
    file: UploadFile = File(...),
    lat: float = Form(..., ge=-90.0, le=90.0),
    lon: float = Form(..., ge=-180.0, le=180.0),
    location_confirmed: bool = Form(...),
    notes: Optional[str] = Form(default=None),
    user: Optional[dict] = Depends(optional_user),
    db: Optional[Session] = Depends(get_optional_db),
):
    if not location_confirmed:
        raise HTTPException(status_code=400, detail="User must confirm the photo location before screening.")

    raw = await file.read()
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit.")

    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
            fmt = (img.format or "").upper()
    except (UnidentifiedImageError, Exception):
        raise HTTPException(status_code=400, detail="Invalid or corrupted image file.")

    if fmt not in ALLOWED_FORMATS:
        raise HTTPException(status_code=400, detail="Unsupported image format. Use JPEG, PNG, or WEBP.")

    exif_lat, exif_lon = extract_exif_gps(raw)

    sites = load_sites()
    nearest = None
    min_dist = float("inf")
    for s in sites:
        d = _haversine_km(lat, lon, s.lat, s.lon)
        if d < min_dist:
            min_dist = d
            nearest = s

    # Keep a record and the photo only where that is really possible
    submission_id = f"TS-{uuid.uuid4().hex[:12]}"
    saved = db is not None and not is_read_only() and user is not None
    if user is None:
        storage_note = "Sign in to keep your photos and screenings; this photo was not kept."
    else:
        storage_note = "This copy does not keep submissions, so the photo was not kept after screening."
    storage_path = None
    if saved:
        storage_path, storage_note = store_photo(user["sub"], submission_id, raw, fmt)
        db.add(TerraScanSubmission(
            id=submission_id, owner_sub=user["sub"], filename=(file.filename or "photo")[:200], image_format=fmt,
            size_bytes=len(raw), lat=lat, lon=lon, exif_lat=exif_lat, exif_lon=exif_lon,
            nearest_site_id=nearest.id if nearest else None,
            distance_km=round(min_dist, 2) if nearest else None, storage_path=storage_path,
        ))
        db.flush()

    return {
        "filename": file.filename,
        "image_format": fmt,
        "confirmed_location": {"lat": lat, "lon": lon},
        "exif_gps_detected": exif_lat is not None and exif_lon is not None,
        "exif_coordinates": {"lat": exif_lat, "lon": exif_lon} if exif_lat is not None else None,
        "submission_id": submission_id if saved else None,
        "photo_stored": storage_path is not None,
        "storage_note": storage_note,
        "screening_indicators": [
            {"indicator": "Visible waste / dumping", "status": "REQUIRES_VISUAL_REVIEW", "note": "Initial upload received; no automated ML claim made without labelled training data."},
            {"indicator": "Algal-bloom / greenness", "status": "REQUIRES_VISUAL_REVIEW", "note": "Visual surface cue only."},
            {"indicator": "Bare soil / vegetation loss", "status": "REQUIRES_VISUAL_REVIEW", "note": "Compare with MineRegen NDVI for multi-year context."},
            {"indicator": "Visible water discolouration", "status": "REQUIRES_VISUAL_REVIEW", "note": "Photographs cannot measure dissolved chemicals or groundwater safety."},
        ],
        "nearest_site_context": {
            "site_id": nearest.id if nearest else None,
            "name": nearest.name if nearest else None,
            "module": nearest.module if nearest else None,
            "distance_km": round(min_dist, 2) if nearest else None,
        },
        "notes": notes,
        "evidence": {
            "class": "DERIVED",
            "source": "TerraScan user-submitted photograph + site proximity lookup",
            "limitations": "Photographs provide visual screening cues only and CANNOT measure methane concentration or groundwater chemistry.",
        },
    }


def _submission_dict(r: TerraScanSubmission) -> dict:
    return {
        "id": r.id, "filename": r.filename, "lat": r.lat, "lon": r.lon, "exif_lat": r.exif_lat, "exif_lon": r.exif_lon,
        "nearest_site_id": r.nearest_site_id, "distance_km": r.distance_km, "photo_stored": r.storage_path is not None,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


def _require_db(db: Optional[Session]) -> Session:
    if db is None:
        raise HTTPException(status_code=503, detail="This copy does not keep submissions.")
    return db


@router.get("/submissions")
def my_submissions(user: dict = Depends(verify_supabase_token), db: Optional[Session] = Depends(get_optional_db)):
    """Only the signed-in person's own submissions."""
    rows = (_require_db(db).query(TerraScanSubmission).filter(TerraScanSubmission.owner_sub == user["sub"])
            .order_by(TerraScanSubmission.created_at.desc()).limit(100).all())
    return {"submissions": [_submission_dict(r) for r in rows]}


def _own(db: Session, submission_id: str, user: dict) -> TerraScanSubmission:
    row = db.query(TerraScanSubmission).filter(TerraScanSubmission.id == submission_id).first()
    # Someone else's submission looks exactly like a missing one
    if not row or row.owner_sub != user["sub"]:
        raise HTTPException(status_code=404, detail="Submission not found.")
    return row


@router.get("/submissions/{submission_id}")
def one_submission(submission_id: str, user: dict = Depends(verify_supabase_token), db: Optional[Session] = Depends(get_optional_db)):
    return _submission_dict(_own(_require_db(db), submission_id, user))


@router.get("/submissions/{submission_id}/photo")
def photo_link(submission_id: str, user: dict = Depends(verify_supabase_token), db: Optional[Session] = Depends(get_optional_db)):
    """A short-lived link to the owner's own photo in the private bucket."""
    row = _own(_require_db(db), submission_id, user)
    settings = _storage_settings()
    if not row.storage_path or not settings:
        raise HTTPException(status_code=404, detail="This photo was not stored.")
    url, key, bucket = settings
    try:
        r = requests.post(f"{url}/storage/v1/object/sign/{bucket}/{row.storage_path}", json={"expiresIn": 300},
                          headers={"Authorization": f"Bearer {key}", "apikey": key}, timeout=15)
        r.raise_for_status()
        signed = r.json()["signedURL"]
    except (requests.RequestException, KeyError, ValueError):
        raise HTTPException(status_code=502, detail="Storage did not give a link to the photo.")
    return {"url": f"{url}/storage/v1{signed}" if signed.startswith("/") else signed, "expires_in_seconds": 300}
