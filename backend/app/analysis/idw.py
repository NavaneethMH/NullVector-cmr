import math
from typing import Any, Dict, List, Tuple
import numpy as np


def _deg_to_meters(lat_ref: float) -> Tuple[float, float]:
    m_per_deg_lat = 111132.92
    m_per_deg_lon = 111412.84 * math.cos(math.radians(lat_ref))
    return m_per_deg_lat, m_per_deg_lon


def idw_point(
    x: float,
    y: float,
    wells_x: np.ndarray,
    wells_y: np.ndarray,
    values: np.ndarray,
    power: float = 2.0,
) -> Tuple[float, float]:
    d = np.sqrt((wells_x - x) ** 2 + (wells_y - y) ** 2)
    min_d = float(np.min(d))
    if min_d == 0.0:
        return float(values[d == 0.0][0]), 0.0
    w = 1.0 / (d ** power)
    val = float(np.sum(w * values) / np.sum(w))
    return val, min_d


def leave_one_out_mae(
    wells_x: np.ndarray,
    wells_y: np.ndarray,
    values: np.ndarray,
    power: float = 2.0,
) -> float:
    errors = []
    n = len(values)
    for i in range(n):
        mask = np.arange(n) != i
        pred, _ = idw_point(wells_x[i], wells_y[i], wells_x[mask], wells_y[mask], values[mask], power)
        errors.append(abs(pred - float(values[i])))
    return round(float(np.mean(errors)), 2)


def compute_idw_grid(
    wells: List[Dict[str, Any]],
    parameter: str,
    power: float = 2.0,
    cell_size_m: float = 500.0,
    max_dist_m: float = 5000.0,
) -> Dict[str, Any]:
    valid = [w for w in wells if w["values"].get(parameter) is not None]
    if len(valid) < 5:
        raise ValueError(f"At least 5 wells with '{parameter}' measurements are required for IDW (found {len(valid)}).")

    lats = np.array([w["lat"] for w in valid], dtype=float)
    lons = np.array([w["lon"] for w in valid], dtype=float)
    vals = np.array([float(w["values"][parameter]) for w in valid], dtype=float)

    lat_ref = float(np.mean(lats))
    lon_ref = float(np.mean(lons))
    m_lat, m_lon = _deg_to_meters(lat_ref)

    wells_x = (lons - lon_ref) * m_lon
    wells_y = (lats - lat_ref) * m_lat

    mae = leave_one_out_mae(wells_x, wells_y, vals, power=power)

    min_x, max_x = float(np.min(wells_x)) - 1000.0, float(np.max(wells_x)) + 1000.0
    min_y, max_y = float(np.min(wells_y)) - 1000.0, float(np.max(wells_y)) + 1000.0

    xs = np.arange(min_x, max_x, cell_size_m)
    ys = np.arange(min_y, max_y, cell_size_m)

    d_lon = cell_size_m / m_lon
    d_lat = cell_size_m / m_lat

    features = []
    for cx in xs:
        for cy in ys:
            est, nearest_m = idw_point(cx + cell_size_m / 2, cy + cell_size_m / 2, wells_x, wells_y, vals, power)
            if nearest_m > max_dist_m:
                continue
            lon0 = lon_ref + cx / m_lon
            lat0 = lat_ref + cy / m_lat
            lon1 = lon0 + d_lon
            lat1 = lat0 + d_lat
            features.append({
                "type": "Feature",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[lon0, lat0], [lon1, lat0], [lon1, lat1], [lon0, lat1], [lon0, lat0]]],
                },
                "properties": {
                    "value": round(est, 2),
                    "nearest_well_km": round(nearest_m / 1000.0, 2),
                },
            })

    return {
        "wells_used": len(valid),
        "grid": {"type": "FeatureCollection", "features": features},
        "validation": {"method": "leave-one-out", "mae": mae},
    }
