from typing import Any, Dict, List
import numpy as np


def detect_methane_anomalies(
    rows: List[Dict[str, Any]],
    window: int = 60,
    z_threshold: float = 2.5,
    min_window_points: int = 10,
    min_valid_days: int = 20,
) -> Dict[str, Any]:
    series = []
    values = [float(r["xch4_ppb"]) for r in rows]

    for i, r in enumerate(rows):
        val = values[i]
        start_idx = max(0, i - window)
        hist = values[start_idx:i]
        anomaly = False
        z_score = None

        if len(hist) >= min_window_points:
            mean = float(np.mean(hist))
            std = float(np.std(hist))
            if std > 0.0:
                z_score = round((val - mean) / std, 2)
                if z_score > z_threshold:
                    anomaly = True

        series.append({
            "date": r["date"],
            "xch4_ppb": val,
            "qa_value": float(r["qa_value"]),
            "z_score": z_score,
            "anomaly": anomaly,
        })

    valid_days = len(series)
    anomaly_count = sum(1 for s in series if s["anomaly"])
    sufficient_data = valid_days >= min_valid_days

    return {
        "valid_days": valid_days,
        "anomaly_count": anomaly_count,
        "sufficient_data": sufficient_data,
        "method": {
            "name": "Rolling Z-Score",
            "window_days": window,
            "z_threshold": z_threshold,
            "min_window_points": min_window_points,
        },
        "series": series,
    }
