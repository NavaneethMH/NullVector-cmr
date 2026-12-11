"""Environmental hotspot detection with spatial clustering.

Uses scikit-learn DBSCAN over normalised coordinates + risk scores so that
clusters of nearby high-risk sites stand out from isolated points. Pure
Python + NumPy; no heavy geospatial stack required.
"""

from typing import Any, Dict, List, Sequence

import numpy as np


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dphi = p2 - p1
    dlambda = np.radians(lon2 - lon1)
    a = np.sin(dphi / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dlambda / 2) ** 2
    return float(2 * r * np.arcsin(np.sqrt(a)))


def detect_hotspots(
    points: Sequence[Dict[str, Any]],
    eps_km: float = 60.0,
    min_samples: int = 2,
    score_weight: float = 0.5,
) -> Dict[str, Any]:
    """Cluster risk-bearing points.

    Each input point: {site_id, name, module, latitude, longitude, score}.
    Returns cluster labels and a summary. Clusters are spatial groupings of
    elevated-risk sites - a screening aid, not proof of a shared cause.
    """
    from sklearn.cluster import DBSCAN

    pts = [p for p in points if p.get("latitude") is not None and p.get("longitude") is not None]
    if len(pts) < 2:
        return {"available": False, "message": "Need at least 2 located points.", "clusters": []}

    lats = np.array([float(p["latitude"]) for p in pts])
    lons = np.array([float(p["longitude"]) for p in pts])
    scores = np.array([float(p.get("score") or 0.0) for p in pts]) / 100.0

    # Convert degrees to approximate km, then weight coordinates by risk so
    # high-risk nearby sites cluster together more readily.
    coords_km = np.column_stack([lats * 111.0, lons * 111.0 * np.cos(np.radians(lats))])
    weighted = coords_km * (1.0 + score_weight * scores[:, None])

    db = DBSCAN(eps=eps_km, min_samples=min_samples).fit(weighted)
    labels = db.labels_

    clusters: Dict[int, List[int]] = {}
    for idx, label in enumerate(labels):
        if label == -1:
            continue
        clusters.setdefault(int(label), []).append(idx)

    results = []
    for label, members in clusters.items():
        members_sorted = sorted(members, key=lambda i: scores[i], reverse=True)
        cluster_pts = [pts[i] for i in members_sorted]
        lat_c = float(np.mean([pts[i]["latitude"] for i in members]))
        lon_c = float(np.mean([pts[i]["longitude"] for i in members]))
        results.append({
            "cluster_id": label + 1,
            "center": {"latitude": round(lat_c, 5), "longitude": round(lon_c, 5)},
            "size": len(members),
            "mean_score": round(float(np.mean([scores[i] for i in members])) * 100, 2),
            "max_score": round(float(np.max([scores[i] for i in members])) * 100, 2),
            "modules": sorted({pts[i]["module"] for i in members}),
            "sites": [
                {"site_id": pts[i]["site_id"], "name": pts[i]["name"],
                 "module": pts[i]["module"], "score": round(scores[i] * 100, 2)}
                for i in members_sorted
            ],
        })
    results.sort(key=lambda c: c["max_score"], reverse=True)
    noise = [pts[i] for i, label in enumerate(labels) if label == -1]

    return {
        "available": True,
        "method": "DBSCAN (risk-weighted, haversine-approx km)",
        "eps_km": eps_km,
        "min_samples": min_samples,
        "n_points": len(pts),
        "n_clusters": len(results),
        "n_noise": len(noise),
        "clusters": results,
        "message": (
            "Spatial clusters of elevated-risk sites - a screening aid for prioritising "
            "investigation, not evidence of a shared contamination source."
        ),
    }