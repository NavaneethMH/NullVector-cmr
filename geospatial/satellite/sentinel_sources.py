"""Satellite mission catalogue for TerraSentinel.

Documents the missions the ingestion layer is designed for, their native
resolution and honest limitations at site scale.
"""

from typing import Dict, List

MISSIONS: List[Dict[str, object]] = [
    {
        "id": "sentinel-2",
        "name": "Sentinel-2 MSI",
        "provider": "ESA / Copernicus",
        "bands": {"B2": "blue", "B3": "green", "B4": "red", "B8": "NIR", "B11": "SWIR1", "B12": "SWIR2"},
        "resolution_m": "10-60",
        "products": ["L2A surface reflectance"],
        "use_cases": ["NDVI / NDWI", "land-cover classification", "change detection"],
    },
    {
        "id": "landsat",
        "name": "Landsat 8/9 OLI",
        "provider": "USGS / NASA",
        "bands": {"B2": "blue", "B3": "green", "B4": "red", "B5": "NIR", "B6": "SWIR1", "B7": "SWIR2"},
        "resolution_m": "30 (100 thermal)",
        "products": ["Collection 2 Level-2"],
        "use_cases": ["long history change detection", "restoration monitoring"],
    },
    {
        "id": "sentinel-5p",
        "name": "Sentinel-5P TROPOMI",
        "provider": "ESA / Copernicus",
        "bands": {"CH4": "methane column", "NO2": "nitrogen dioxide", "CO": "carbon monoxide"},
        "resolution_m": "~5500 x 7000 (CH4)",
        "products": ["L2 methane"],
        "use_cases": ["regional methane anomaly screening"],
        "limitations": "Too coarse to attribute emissions to an individual landfill.",
    },
    {
        "id": "emit",
        "name": "NASA EMIT",
        "provider": "NASA",
        "bands": {"CH4": "methane enhancement"},
        "resolution_m": "~60",
        "products": ["L2A reflectance", "CH4 enhancement"],
        "use_cases": ["methane plume screening, minerals"],
        "limitations": "Detects strong enhancements; landfill-scale quantification remains uncertain.",
    },
]

MISSION_INDEX: Dict[str, Dict[str, object]] = {m["id"]: m for m in MISSIONS}


def get_mission(mission_id: str) -> Dict[str, object] | None:
    return MISSION_INDEX.get(mission_id)