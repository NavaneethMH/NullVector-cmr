"""Geospatial hotspot detection - CLI wrapper.

The implementation lives in the backend intelligence layer so the API and
this script share one code path: backend/app/modules/intelligence/hotspots.py
"""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.modules.intelligence.hotspots import detect_hotspots  # noqa: E402

__all__ = ["detect_hotspots"]

if __name__ == "__main__":
    demo_points = [
        {"site_id": 1, "name": "Deonar", "module": "methane", "latitude": 19.05, "longitude": 72.92, "score": 92},
        {"site_id": 2, "name": "Ghazipur", "module": "methane", "latitude": 28.62, "longitude": 77.32, "score": 88},
        {"site_id": 3, "name": "Okhla", "module": "methane", "latitude": 28.55, "longitude": 77.29, "score": 85},
        {"site_id": 4, "name": "Perungudi", "module": "methane", "latitude": 12.96, "longitude": 80.24, "score": 71},
        {"site_id": 5, "name": "Jharia", "module": "mine", "latitude": 23.74, "longitude": 86.41, "score": 66},
    ]
    result = detect_hotspots(demo_points)
    for cluster in result["clusters"]:
        print(f"Cluster {cluster['cluster_id']}: {cluster['size']} sites, max score {cluster['max_score']}")
        for s in cluster["sites"]:
            print(f"   - {s['name']} ({s['module']}) {s['score']}")