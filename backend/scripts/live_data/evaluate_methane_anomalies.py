"""Compare rolling z-score and Isolation Forest anomaly flags on the real Sentinel-5P landfill series.

No verified emission events exist for this landfill, so precision, recall and F1 cannot be
measured, and none are claimed. What can be checked (docs/09-AI-ML-Technical-Document.md 3.4):
- how often each method flags a day, and how much the two agree;
- whether flags crowd into one season (a sign of a seasonal effect, not the landfill);
- whether flagged days have fewer site pixels (a sign of retrieval noise).
The series is the landfill's local excess (site minus the 20-80 km ring), which removes the
regional rise and seasonal swing. Results go to data/live/methane_anomaly_comparison.json.

    python scripts/live_data/evaluate_methane_anomalies.py
"""
import csv
import datetime as dt
import json
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.ensemble import IsolationForest

LIVE = Path(__file__).resolve().parents[2] / "data" / "live"
WINDOW_DAYS = 60  # calendar days, not readings: cloud gaps must not stretch the window
Z_THRESHOLD = 2.5
MIN_POINTS = 10


def load():
    rows = []
    with (LIVE / "landfill_methane_daily.csv").open() as f:
        for r in csv.DictReader(f):
            if r["enhancement_ppb"] not in ("", None):
                rows.append({"date": dt.date.fromisoformat(r["date"]), "excess": float(r["enhancement_ppb"]),
                             "n_site": int(r["n_site"])})
    return sorted(rows, key=lambda r: r["date"])


def zscore_flags(rows):
    flags = []
    for i, r in enumerate(rows):
        hist = [x["excess"] for x in rows[:i] if (r["date"] - x["date"]).days <= WINDOW_DAYS]
        if len(hist) < MIN_POINTS or np.std(hist) == 0:
            flags.append(False)
            continue
        flags.append((r["excess"] - np.mean(hist)) / np.std(hist) > Z_THRESHOLD)
    return flags


def iforest_flags(rows, contamination):
    x = np.array([[r["excess"]] for r in rows])
    model = IsolationForest(contamination=contamination, random_state=42).fit(x)
    raw = model.predict(x) == -1
    # Only unusually high values matter for an emission check
    return [bool(f and r["excess"] > np.median(x)) for f, r in zip(raw, rows)]


def season(d):
    return {12: "winter", 1: "winter", 2: "winter", 3: "summer", 4: "summer", 5: "summer",
            6: "monsoon", 7: "monsoon", 8: "monsoon", 9: "monsoon"}.get(d.month, "post-monsoon")


def main():
    rows = load()
    z = zscore_flags(rows)
    # Match the z-score's flag rate, so the comparison is about which days, not how many
    rate = max(sum(z) / len(rows), 0.01)
    iso = iforest_flags(rows, contamination=min(rate, 0.5))

    def summary(flags):
        flagged = [r for r, f in zip(rows, flags) if f]
        return {
            "flagged_days": len(flagged),
            "flag_rate": round(len(flagged) / len(rows), 3),
            "by_season": dict(Counter(season(r["date"]) for r in flagged)),
            "median_site_pixels_flagged": float(np.median([r["n_site"] for r in flagged])) if flagged else None,
        }

    both = sum(1 for a, b in zip(z, iso) if a and b)
    either = sum(1 for a, b in zip(z, iso) if a or b)
    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "series": "Landfill local excess (site pixels within 7 km minus 20-80 km ring median), Sentinel-5P OFFL, qa >= 0.5",
        "days_with_a_value": len(rows),
        "first_day": rows[0]["date"].isoformat(),
        "last_day": rows[-1]["date"].isoformat(),
        "median_site_pixels_all_days": float(np.median([r["n_site"] for r in rows])),
        "by_season_all_days": dict(Counter(season(r["date"]) for r in rows)),
        "rolling_z_score": {"window_days": WINDOW_DAYS, "threshold": Z_THRESHOLD, **summary(z)},
        "isolation_forest": {"contamination": round(min(rate, 0.5), 3), "high_side_only": True, **summary(iso)},
        "agreement": {"both": both, "either": either, "jaccard": round(both / either, 3) if either else None},
        "validation": "No verified emission events exist, so precision, recall and F1 cannot be measured. "
                      "Isolation Forest is not used in the app: it cannot be shown to be better than the z-score.",
    }
    (LIVE / "methane_anomaly_comparison.json").write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
