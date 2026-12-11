"""Train, benchmark and save monthly forecasts from the real satellite series.

The honest-evaluation rules used here:
- Work in months (the median of all clear passes in a month); months with no clear pass stay empty.
- TEST = the latest 12 months. No model sees them while being trained or chosen.
- VALIDATION = forecasts made from every month in the 24 months before the test window,
  1 to 6 months ahead, using only data available at that time. The model with the lowest
  validation error is chosen.
- Every model is compared with simple baselines. A model only earns its place if it beats
  "same month last year".
- The final model is refitted on all data and forecasts the next 6 months. The shaded range
  is the 10th-90th percentile of the chosen model's own past errors at each horizon.

    python scripts/live_data/train_forecasts.py
"""
import csv
import datetime as dt
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.linear_model import Ridge

ROOT = Path(__file__).resolve().parents[2]
LIVE = ROOT / "data" / "live"
REPORT = ROOT.parent / "docs" / "FORECAST-REPORT.md"
HORIZON = 6
TEST_MONTHS = 12
VAL_MONTHS = 24
STALE_DAYS = 183  # about 6 months


# ---------- data ----------
def month_index(d: str) -> int:
    y, m = int(d[:4]), int(d[5:7])
    return y * 12 + (m - 1)


def month_label(i: int) -> str:
    return f"{i // 12:04d}-{i % 12 + 1:02d}"


def load_monthly(path: Path, column: str):
    by_month = {}
    last_date = None
    with path.open() as f:
        for r in csv.DictReader(f):
            if r[column] in ("", None):
                continue
            by_month.setdefault(month_index(r["date"]), []).append(float(r[column]))
            last_date = max(last_date or r["date"], r["date"])
    months = np.array(sorted(by_month))
    values = np.array([np.median(by_month[m]) for m in months])
    counts = np.array([len(by_month[m]) for m in months])
    return months, values, counts, last_date


# ---------- models: each takes history (months, values) and returns f(target_months) ----------
def seasonal_naive(m, v):
    lookup = dict(zip(m.tolist(), v.tolist()))
    def f(t):
        out = []
        for x in t:
            back = x - 12
            while back not in lookup and back > m.min():
                back -= 12  # skip years where that month had no clear pass
            out.append(lookup.get(back, np.nan))
        return np.array(out)
    return f


def recent_mean(m, v):
    level = float(np.mean(v[-3:]))
    return lambda t: np.full(len(t), level)


def climatology(m, v):
    cal = m % 12
    means = {c: float(v[cal == c].mean()) for c in np.unique(cal)}
    overall = float(v.mean())
    return lambda t: np.array([means.get(x % 12, overall) for x in t])


def _season_features(t, origin):
    t = np.asarray(t, dtype=float)
    ang = 2 * np.pi * (t % 12) / 12
    return np.column_stack([(t - origin) / 12.0, np.sin(ang), np.cos(ang), np.sin(2 * ang), np.cos(2 * ang)])


def trend_season(m, v):
    origin = float(m.max())
    model = Ridge(alpha=1.0).fit(_season_features(m, origin), v)
    return lambda t: model.predict(_season_features(t, origin))


def boosted(m, v):
    origin = float(m.max())
    clim = climatology(m, v)
    lookup = dict(zip(m.tolist(), v.tolist()))

    def feats(t):
        lag12 = np.array([lookup.get(x - 12, clim([x])[0]) for x in t])
        return np.column_stack([_season_features(t, origin), lag12])

    model = GradientBoostingRegressor(n_estimators=200, max_depth=2, learning_rate=0.05,
                                      subsample=0.8, random_state=42).fit(feats(m), v)
    return lambda t: model.predict(feats(t))


MODELS = {
    "Same month last year (baseline)": seasonal_naive,
    "Average of last 3 months (baseline)": recent_mean,
    "Average for that calendar month (baseline)": climatology,
    "Trend + seasonal regression": trend_season,
    "Gradient boosting": boosted,
}
BASELINE = "Same month last year (baseline)"


# ---------- evaluation ----------
def rolling_errors(build, months, values, origins):
    """Forecast 1..HORIZON months ahead from each origin using only earlier data."""
    errs = {h: [] for h in range(1, HORIZON + 1)}
    lookup = dict(zip(months.tolist(), values.tolist()))
    for o in origins:
        hist = months <= o
        if hist.sum() < 24:
            continue
        f = build(months[hist], values[hist])
        targets = [o + h for h in range(1, HORIZON + 1)]
        preds = f(targets)
        for h, t, p in zip(range(1, HORIZON + 1), targets, preds):
            if t in lookup and np.isfinite(p):
                errs[h].append(lookup[t] - p)
    return errs


def mae(errs):
    flat = [e for es in errs.values() for e in es]
    return float(np.mean(np.abs(flat))) if flat else float("nan")


def benchmark(months, values):
    last = int(months.max())
    test_start = last - TEST_MONTHS + 1
    val_origins = range(test_start - VAL_MONTHS - 1, test_start - 1)

    results = []
    for name, build in MODELS.items():
        val = rolling_errors(build, months[months < test_start], values[months < test_start], val_origins)
        # Test: one model trained on everything before the window, predicting all 12 months
        train = months < test_start
        f = build(months[train], values[train])
        test_m = months[~train]
        preds = f(test_m)
        resid = values[~train] - preds
        ok = np.isfinite(resid)
        results.append({
            "name": name,
            "validation_mae": round(mae(val), 4),
            "test_mae": round(float(np.mean(np.abs(resid[ok]))), 4) if ok.any() else None,
            "test_rmse": round(float(np.sqrt(np.mean(resid[ok] ** 2))), 4) if ok.any() else None,
            "test_bias": round(float(np.mean(resid[ok])), 4) if ok.any() else None,
            "test_months_scored": int(ok.sum()),
        })
    base = next(r for r in results if r["name"] == BASELINE)
    for r in results:
        if r["test_mae"] and base["test_mae"]:
            r["test_skill_vs_last_year"] = round(1 - r["test_mae"] / base["test_mae"], 3)
    chosen = min(results, key=lambda r: r["validation_mae"] if np.isfinite(r["validation_mae"]) else 9e9)
    return results, chosen, month_label(test_start), month_label(last)


def interval_quantiles(build, months, values):
    """Past errors of the chosen model at each horizon, over validation and test origins."""
    last = int(months.max())
    errs = rolling_errors(build, months, values, range(last - TEST_MONTHS - VAL_MONTHS, last))
    q = {}
    for h, es in errs.items():
        pool = es if len(es) >= 8 else [e for v in errs.values() for e in v]
        q[h] = (float(np.quantile(pool, 0.1)), float(np.quantile(pool, 0.9)))
    return q


def deployable(models, chosen_name):
    """Show a forecast only if the chosen model beat 'same month last year' on the unseen test year."""
    chosen = next(m for m in models if m["name"] == chosen_name)
    base = next(m for m in models if m["name"] == BASELINE)
    if chosen.get("test_mae") is None or base.get("test_mae") is None:
        return False, "The model could not be scored on the test year."
    if chosen["test_mae"] < base["test_mae"]:
        return True, None
    return False, (f"Not shown: on the unseen test year the model was off by about {chosen['test_mae']:.1f}, "
                   f"worse than simply repeating the same month last year ({base['test_mae']:.1f}).")


# ---------- run one series ----------
def run(cfg):
    months, values, counts, last_date = load_monthly(LIVE / cfg["csv"], cfg["column"])
    results, chosen, test_from, test_to = benchmark(months, values)
    build = MODELS[chosen["name"]]
    f = build(months, values)
    q = interval_quantiles(build, months, values)
    start = int(months.max())
    future = [start + h for h in range(1, HORIZON + 1)]
    preds = f(future)
    shown, withheld_reason = deployable(results, chosen["name"])

    extra = {}
    if cfg.get("extra_column"):
        em, ev, ec, _ = load_monthly(LIVE / cfg["csv"], cfg["extra_column"])
        extra = {month_label(int(m)): round(float(v), 2) for m, v in zip(em, ev)}

    age_days = (dt.date.today() - dt.date.fromisoformat(last_date)).days
    out = {
        "site": cfg["site"],
        "title": cfg["title"],
        "place": cfg["place"],
        "variable": cfg["variable"],
        "unit": cfg["unit"],
        "source": cfg["source"],
        "licence": cfg["licence"],
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "latest_observation": last_date,
        "data_age_days": age_days,
        "stale": age_days > STALE_DAYS,
        "evidence": {"history": "OBSERVED", "forecast": "MODELLED"},
        "history": [
            {"month": month_label(int(m)), "value": round(float(v), 4), "passes": int(c),
             **({"local_excess": extra.get(month_label(int(m)))} if extra else {})}
            for m, v, c in zip(months, values, counts)
        ],
        # Withheld entirely when the model failed its test: a bad forecast is worse than none
        "forecast": [
            {"month": month_label(t), "value": round(float(p), 4),
             "low": round(float(p + q[h][0]), 4), "high": round(float(p + q[h][1]), 4)}
            for h, (t, p) in enumerate(zip(future, preds), 1)
        ] if shown else [],
        "forecast_withheld": None if shown else withheld_reason,
        "benchmark": {
            "test_window": f"{test_from} to {test_to}",
            "validation": f"forecasts 1-{HORIZON} months ahead from each of the {VAL_MONTHS} months before the test window",
            "chosen": chosen["name"],
            "models": results,
        },
        "limitations": cfg["limitations"],
        "map": cfg["map"](),
    }
    path = LIVE / f"forecast_{cfg['site']}.json"
    path.write_text(json.dumps(out, indent=1))
    print(f"{cfg['site']}: {len(months)} months, latest {last_date} ({age_days} days old), chosen: {chosen['name']}")
    for r in results:
        print(f"   {r['name']:<45} val MAE {r['validation_mae']:<8} test MAE {r['test_mae']:<8} skill {r.get('test_skill_vs_last_year')}")
    return out


SERIES = [
    {
        "site": "mine-real",
        "csv": "mine_ndvi_scenes.csv",
        # The real outline, so the map pages can draw where the numbers come from
        "map": lambda: {"outline": json.loads((LIVE / "mine_outline.geojson").read_text())},
        "column": "ndvi_mean",
        "title": "Vegetation over a mapped mine near Ballari",
        "place": "Mining area #5748 in Maus et al. (2022), about 45 km², Ballari district, Karnataka",
        "variable": "Mean NDVI of clear pixels",
        "unit": "NDVI",
        "source": "Sentinel-2 L2A via Earth Search (Element 84); mine outline: Maus et al. 2022, doi:10.1594/PANGAEA.942325",
        "licence": "Copernicus Sentinel data (free and open); mine outline CC BY-SA 4.0",
        "limitations": [
            "NDVI measures greenness only. Weeds or crops can raise it without real land recovery.",
            "The mapped mining area also covers processing plant, roads and settling ponds, not only pits.",
            "It says nothing about soil or water contamination.",
            "Monsoon months often have no clear pass, so some months are missing.",
            "A forecast continues past patterns; it cannot know about new mining or restoration work.",
        ],
    },
    {
        # Forecast the regional level, not the landfill pixels: over Bengaluru, clouds and
        # haze leave the pixels over the landfill usable in only about half of all months
        # (often 1-2 days), while the 20-80 km ring has data most months. Chosen from data
        # coverage before any test result was seen.
        "site": "landfill-real",
        "csv": "landfill_methane_daily.csv",
        "map": lambda: {"point": [13.1005, 77.6512], "site_km": 7, "ring_km": [20, 80]},
        "column": "background_ppb",
        "extra_column": "enhancement_ppb",
        "title": "Methane around the Mittaganahalli landfill",
        "place": "Regional level: Sentinel-5P pixels 20-80 km from the Mittaganahalli-Bellahalli landfill, Bengaluru",
        "variable": "Column-average methane (XCH4), regional median",
        "unit": "ppb",
        "source": "Sentinel-5P TROPOMI L2 CH4 (OFFL) via Microsoft Planetary Computer",
        "licence": "Copernicus Sentinel data (free and open)",
        "limitations": [
            "This forecasts the regional methane level, not the landfill itself.",
            "The landfill's own excess (pixels within 7 km minus the region) is shown as measured, "
            "but it is not forecast: clouds leave it with readings in only about half of all months.",
            "One TROPOMI pixel is about 5.5 x 7 km, far larger than the landfill.",
            "Clouds remove most monsoon days.",
        ],
    },
]


def write_report():
    outs = [json.loads(p.read_text()) for p in sorted(LIVE.glob("forecast_*.json"))]
    lines = ["# Forecast benchmark report", "",
             "Generated by `backend/scripts/live_data/train_forecasts.py` from real satellite data.",
             "History is OBSERVED; forecasts are MODELLED. Test months were never seen during training or model choice.", ""]
    for o in outs:
        b = o["benchmark"]
        lines += [f"## {o['title']}", "",
                  f"- Place: {o['place']}",
                  f"- Data: {o['source']} ({o['licence']})",
                  f"- Months with data: {len(o['history'])}; latest observation **{o['latest_observation']}** ({o['data_age_days']} days old)",
                  f"- Test window: {b['test_window']}. Validation: {b['validation']}.",
                  f"- Chosen on validation error: **{b['chosen']}**", "",
                  f"| Model | Validation MAE | Test MAE | Test RMSE | Skill vs same month last year |",
                  "|---|---|---|---|---|"]
        for r in b["models"]:
            mark = " (chosen)" if r["name"] == b["chosen"] else ""
            lines.append(f"| {r['name']}{mark} | {r['validation_mae']} | {r['test_mae']} | {r['test_rmse']} | {r.get('test_skill_vs_last_year')} |")
        lines += ["", "Skill = 1 - (model test MAE / baseline test MAE). Above 0 beats the baseline; 0.2 means 20 % less error.", "",
                  "Limitations:", *[f"- {x}" for x in o["limitations"]], ""]
    lines += ["## What is not forecast, and why", "",
              "- **Groundwater (AquaTrace):** no up-to-date, repeated well measurements are available from a free API. "
              "The 22 wells in the demo are synthetic and from one date. A forecast would need real CGWB or lab results "
              "measured several times a year.", ""]
    REPORT.write_text("\n".join(lines))
    print(f"Report -> {REPORT}")


if __name__ == "__main__":
    # Optional: name the series to retrain, e.g. `train_forecasts.py mine-real`. Default: all.
    wanted = set(sys.argv[1:])
    for cfg in SERIES:
        if (not wanted or cfg["site"] in wanted) and (LIVE / cfg["csv"]).exists():
            run(cfg)
    write_report()
