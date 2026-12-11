import io
import math
import os
from typing import Optional, Tuple
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from PIL import ExifTags, Image, UnidentifiedImageError
from app.data_access import load_sites

router = APIRouter(prefix="/api/terrascan", tags=["terrascan"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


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
    storage_configured = bool(os.getenv("SUPABASE_URL", "").strip() and os.getenv("SUPABASE_STORAGE_BUCKET", "").strip())

    sites = load_sites()
    nearest = None
    min_dist = float("inf")
    for s in sites:
        d = _haversine_km(lat, lon, s.lat, s.lon)
        if d < min_dist:
            min_dist = d
            nearest = s

    return {
        "filename": file.filename,
        "image_format": fmt,
        "confirmed_location": {"lat": lat, "lon": lon},
        "exif_gps_detected": exif_lat is not None and exif_lon is not None,
        "exif_coordinates": {"lat": exif_lat, "lon": exif_lon} if exif_lat is not None else None,
        "storage_status": "ready" if storage_configured else "pending_credentials",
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
