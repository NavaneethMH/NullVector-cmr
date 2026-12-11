"""STAC-compatible satellite data discovery helpers.

Uses pystac-client when installed and EODAG configuration when present.
When no network or library is available, returns a clear offline status so
the platform keeps working with the labelled demo dataset.
"""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

CATALOGUES: Dict[str, str] = {
    "earth_search": "https://earth-search.aws.element84.com/v1",
    "planetary_computer": "https://planetarycomputer.microsoft.com/api/stac/v1",
    "copernicus": "https://catalogue.dataspace.copernicus.eu/stac",
}

# Collection names per mission (Earth Search / Planetary Computer conventions).
COLLECTIONS: Dict[str, List[str]] = {
    "sentinel-2": ["sentinel-2-l2a"],
    "landsat": ["landsat-c2-l2"],
    "emit": ["emit-l2a-reflectance"],
    "sentinel-5p": ["sentinel-5p-l2"],
}


@dataclass
class StacStatus:
    available: bool
    library: Optional[str]
    message: str


def stac_status() -> StacStatus:
    try:
        import pystac_client  # noqa: F401

        return StacStatus(True, "pystac-client", "STAC discovery available.")
    except Exception:
        return StacStatus(
            False,
            None,
            "pystac-client is not installed. The platform runs on the labelled demo dataset; "
            "install pystac-client to enable live STAC discovery.",
        )


def search(
    catalogue: str = "earth_search",
    mission: str = "sentinel-2",
    bbox: Optional[List[float]] = None,
    datetime_range: Optional[str] = None,
    limit: int = 10,
) -> Dict[str, Any]:
    """Search a STAC catalogue. Returns item summaries or an offline status.

    bbox format: [west, south, east, north]
    datetime_range format: "2024-01-01/2024-06-30"
    """
    status = stac_status()
    if not status.available:
        return {
            "available": False,
            "message": status.message,
            "catalogue": catalogue,
            "mission": mission,
            "items": [],
        }
    try:
        from pystac_client import Client

        client = Client.open(CATALOGUES[catalogue])
        kwargs: Dict[str, Any] = {
            "collections": COLLECTIONS.get(mission, [mission]),
            "max_items": limit,
        }
        if bbox:
            kwargs["bbox"] = bbox
        if datetime_range:
            kwargs["datetime"] = datetime_range
        results = client.search(**kwargs)
        items = []
        for item in results.items():
            items.append(
                {
                    "id": item.id,
                    "datetime": str(item.datetime),
                    "cloud_cover": item.properties.get("eo:cloud_cover"),
                    "platform": item.properties.get("platform"),
                    "assets": list(item.assets.keys()),
                }
            )
        return {
            "available": True,
            "message": f"Found {len(items)} STAC items.",
            "catalogue": catalogue,
            "mission": mission,
            "items": items,
        }
    except Exception as exc:  # pragma: no cover - network dependent
        return {
            "available": False,
            "message": f"STAC search failed ({exc}). Offline demo data remains available.",
            "catalogue": catalogue,
            "mission": mission,
            "items": [],
        }