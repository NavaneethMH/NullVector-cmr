from fastapi import APIRouter, HTTPException, Query
from app.analysis.methane_anomaly import detect_methane_anomalies
from app.data_access import load_geojson, load_meta, load_methane_series

router = APIRouter(prefix="/api/methanemap", tags=["methanemap"])


@router.get("/series")
def get_methane_series(site: str = Query(..., description="Site ID, e.g. methane-1")):
    try:
        meta = load_meta(site)
        rows = load_methane_series(site)
        site_geojson = load_geojson(site, "site.geojson")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    analysis = detect_methane_anomalies(rows)
    return {
        "site": site,
        "name": meta.get("name", site),
        "valid_days": analysis["valid_days"],
        "total_days": meta.get("total_days", analysis["valid_days"]),
        "anomaly_count": analysis["anomaly_count"],
        "sufficient_data": analysis["sufficient_data"],
        "method": analysis["method"],
        "series": analysis["series"],
        "site_geojson": site_geojson,
        "evidence": {
            "class": meta.get("evidence_class", "SYNTHETIC"),
            "source": meta.get("source", "Unknown"),
            "date": meta.get("date_range"),
            "coverage": f"{analysis['valid_days']} valid days",
            "limitations": meta.get("limitations", "Satellite pixel (~5.5x7 km) is larger than a single landfill."),
        },
    }
