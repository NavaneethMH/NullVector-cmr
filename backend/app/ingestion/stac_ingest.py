import logging
import os
from typing import Any, Dict, List

logger = logging.getLogger("terrasentinel.ingestion")


def build_stac_query(bbox: List[float], date_range: str, collection: str = "sentinel-2-l2a") -> Dict[str, Any]:
    if len(bbox) != 4:
        raise ValueError("bbox must be [min_lon, min_lat, max_lon, max_lat]")
    return {
        "collections": [collection],
        "bbox": bbox,
        "datetime": date_range,
        "limit": 10,
    }


def check_ingestion_credentials() -> Dict[str, bool]:
    return {
        "copernicus_configured": bool(os.getenv("COPERNICUS_CLIENT_ID") and os.getenv("COPERNICUS_CLIENT_SECRET")),
        "database_configured": bool(os.getenv("DATABASE_URL")),
    }
