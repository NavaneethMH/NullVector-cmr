from fastapi import APIRouter, HTTPException, Query
from app.data_access import load_geojson, load_meta

router = APIRouter(prefix="/api/mineregen", tags=["mineregen"])


@router.get("/change")
def get_mineregen_change(site: str = Query(..., description="Site ID, e.g. mine-1")):
    try:
        meta = load_meta(site)
        boundary = load_geojson(site, "boundary.geojson")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    return {
        "site": site,
        "name": meta.get("name", site),
        "date_before": meta.get("date_before"),
        "date_after": meta.get("date_after"),
        "cloud_pct_before": meta.get("cloud_pct_before"),
        "cloud_pct_after": meta.get("cloud_pct_after"),
        "bounds": meta.get("bounds"),
        "stats": meta.get("stats"),
        "processing": meta.get("processing"),
        "boundary": boundary,
        "images": {
            "ndvi_before": f"/static/{site}/ndvi_before.png",
            "ndvi_after": f"/static/{site}/ndvi_after.png",
            "change": f"/static/{site}/change.png",
        },
        "evidence": {
            "class": meta.get("evidence_class", "SYNTHETIC"),
            "source": meta.get("source", "Sentinel-2 L2A"),
            "date": f"{meta.get('date_before')} to {meta.get('date_after')}",
            "limitations": meta.get("limitations", "Vegetation recovery does not prove soil or water safety."),
        },
    }
