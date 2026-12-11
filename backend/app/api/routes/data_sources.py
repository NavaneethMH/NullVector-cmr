"""Data source catalogue endpoints."""

from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.dataset import Dataset

router = APIRouter()

CATALOGUE = [
    {
        "id": "nasa-earthdata", "name": "NASA Earthdata / EMIT", "type": "satellite",
        "provider": "NASA", "modules": ["methane", "mine"],
        "status": "integration-ready",
        "resolution": "EMIT ~60 m; methane imaging spectrometer",
        "license": "Open (NASA terms)",
        "attribution": "NASA Earthdata (https://earthdata.nasa.gov)",
        "note": "Imaging-spectrometer methane enhancements; cannot resolve individual landfill plumes reliably.",
    },
    {
        "id": "sentinel-5p", "name": "Copernicus Sentinel-5P / TROPOMI", "type": "satellite",
        "provider": "ESA / Copernicus", "modules": ["methane"],
        "status": "integration-ready",
        "resolution": "~5.5 x 7 km (CH4)",
        "license": "Open (Copernicus)",
        "attribution": "Contains modified Copernicus Sentinel data",
        "note": "Regional methane columns; coarse spatial resolution for site-level attribution.",
    },
    {
        "id": "sentinel-2", "name": "Copernicus Sentinel-2 MSI", "type": "satellite",
        "provider": "ESA / Copernicus", "modules": ["mine", "aqua"],
        "status": "integration-ready",
        "resolution": "10-60 m",
        "license": "Open (Copernicus)",
        "attribution": "Contains modified Copernicus Sentinel data",
        "note": "Optical bands for NDVI/NDWI and land-cover analysis.",
    },
    {
        "id": "landsat", "name": "USGS Landsat 8/9", "type": "satellite",
        "provider": "USGS / NASA", "modules": ["mine"],
        "status": "integration-ready",
        "resolution": "30 m",
        "license": "Open (USGS)",
        "attribution": "USGS Earth Resources Observation and Science Center",
        "note": "Long historical record useful for change detection.",
    },
    {
        "id": "cgwb", "name": "Central Ground Water Board", "type": "water",
        "provider": "Government of India", "modules": ["aqua"],
        "status": "integration-ready",
        "resolution": "Point wells",
        "license": "Government Open Data",
        "attribution": "CGWB, Ministry of Jal Shakti",
        "note": "Groundwater level and quality records.",
    },
    {
        "id": "india-wris", "name": "India-WRIS", "type": "water",
        "provider": "Government of India", "modules": ["aqua"],
        "status": "integration-ready",
        "resolution": "Point wells",
        "license": "Government Open Data",
        "attribution": "India-WRIS, Ministry of Jal Shakti",
        "note": "Water resources information system.",
    },
    {
        "id": "osm", "name": "OpenStreetMap", "type": "basemap",
        "provider": "OSM contributors", "modules": ["methane", "aqua", "mine"],
        "status": "integrated",
        "resolution": "Vector",
        "license": "ODbL",
        "attribution": "© OpenStreetMap contributors",
        "note": "Basemap and administrative boundaries.",
    },
    {
        "id": "demo-dataset", "name": "TerraSentinel Demo Dataset (synthetic)", "type": "demo",
        "provider": "TerraSentinel", "modules": ["methane", "aqua", "mine"],
        "status": "integrated", "resolution": "N/A",
        "license": "CC0 (synthetic)", "attribution": "Generated for offline demonstration",
        "note": "SYNTHETIC values for offline demo; site names reference real places for familiarity only.",
    },
]


@router.get("")
def list_sources() -> List[Dict[str, Any]]:
    return CATALOGUE


@router.get("/datasets")
def list_datasets(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(Dataset).order_by(Dataset.id).all()
    return [
        {
            "id": d.id, "name": d.name, "source": d.source, "license": d.license,
            "attribution": d.attribution,
            "spatial_resolution_meters": (
                float(d.spatial_resolution_meters) if d.spatial_resolution_meters else None
            ),
            "is_simulated": d.is_simulated, "metadata": d.metadata_json,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in rows
    ]