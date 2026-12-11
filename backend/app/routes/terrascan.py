import math
from typing import Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.data_access import load_sites

router = APIRouter(prefix="/api/terrascan", tags=["terrascan"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = math.sin(d_lat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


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

    filename = (file.filename or "").lower()
    if not any(filename.endswith(ext) for ext in ALLOWED_EXTENSIONS):
        raise HTTPException(status_code=400, detail="Unsupported image format. Use JPG, PNG, or WEBP.")

    raw = await file.read()
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit.")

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
        "confirmed_location": {"lat": lat, "lon": lon},
        "exif_gps_detected": False,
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
