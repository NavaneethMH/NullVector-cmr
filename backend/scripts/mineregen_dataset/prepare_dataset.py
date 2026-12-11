"""
MineRegen dataset preparation pipeline (Stage 4.6).

Builds a *candidate* sample design and Sentinel-2 features for mineregen-rf-v1.
It never creates labels: every point carries an empty `verified_class` column
that a person must fill in after checking the location against imagery.

Steps (run in order; each writes into --out, default backend/raw_data/mineregen):

    python prepare_dataset.py manifest     # record sources, download mining polygons, verify hash
    python prepare_dataset.py candidates   # candidate points + spatially separated train/validation/test split
    python prepare_dataset.py features     # Sentinel-2 B2, B3, B4, B8, NDVI at each candidate point
    python prepare_dataset.py assemble     # join features with VERIFIED labels only
    python prepare_dataset.py check        # readiness checks (class counts per split, leakage, missing values)

Run from backend/ with the packages in requirements-scripts.txt installed.
Behind an HTTPS proxy, GDAL may need CURL_CA_BUNDLE set to the proxy's CA bundle.
See docs/MINEREGEN-DATASET-ACQUISITION.md for the reasoning behind each choice.
"""
import argparse
import csv
import datetime as dt
import hashlib
import json
import math
import sys
import urllib.request
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = HERE.parent.parent / "raw_data" / "mineregen"
WC_PX_DEG = 1 / 12000  # ESA WorldCover pixel size: 8.333e-5 degrees
FEATURES = ["B2", "B3", "B4", "B8", "NDVI"]  # must match backend/app/ml/registry.py
SPLITS = ["train", "validation", "test"]
POINT_COLUMNS = [
    "point_id", "lon", "lat", "candidate_class", "candidate_rule", "worldcover_class", "in_mining_polygon",
    "mine_complex_id", "block_id", "split",
    # Filled in by a human verifier, never by this script:
    "verified_class", "verifier", "verification_date", "verification_imagery", "notes",
]


def load_config(path):
    with open(path) as f:
        return json.load(f)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def utc_now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


# --------------------------------------------------------------------------- manifest
def cmd_manifest(cfg, out):
    """Record every source used, download the mining polygons and verify their checksum."""
    import rasterio
    from pystac_client import Client

    out.mkdir(parents=True, exist_ok=True)
    gpkg = out / "global_mining_polygons_v2.gpkg"
    mp = cfg["mining_polygons"]
    if not gpkg.exists():
        print(f"Downloading {mp['url']} ...")
        urllib.request.urlretrieve(mp["url"], gpkg)
    digest = sha256(gpkg)
    if digest != mp["expected_sha256"]:
        sys.exit(f"Mining polygons checksum mismatch: got {digest}, expected {mp['expected_sha256']}. "
                 "The file changed upstream; inspect it before updating config.json.")

    with rasterio.open(cfg["worldcover"]["url"]) as src:
        wc_info = {"crs": str(src.crs), "pixel_size_deg": src.res[0], "bounds": list(src.bounds)}

    s2 = cfg["sentinel2"]
    period = f"{cfg['reference_period']['start']}/{cfg['reference_period']['end']}"
    items = list(Client.open(s2["stac_url"]).search(
        collections=[s2["collection"]], bbox=cfg["aoi"]["bbox_lonlat"], datetime=period).items())
    scenes = sorted(({
        "id": it.id, "date": it.properties["datetime"][:10], "tile": it.properties.get("grid:code"),
        "cloud_pct": it.properties.get("eo:cloud_cover"), "processing_baseline": it.properties.get("s2:processing_baseline"),
        "used": it.properties.get("eo:cloud_cover", 100) <= s2["max_scene_cloud_pct"],
    } for it in items), key=lambda r: (r["date"], r["tile"], r["id"]))
    baselines = sorted({r["processing_baseline"] for r in scenes if r["used"]})

    manifest = {
        "created_utc": utc_now(),
        "aoi": cfg["aoi"], "reference_period": cfg["reference_period"],
        "sources": {
            "mining_polygons": {**mp, "local_file": str(gpkg), "sha256": digest},
            "worldcover": {**cfg["worldcover"], **wc_info},
            "sentinel2": {"stac_url": s2["stac_url"], "collection": s2["collection"], "licence":
                          "Copernicus Sentinel data, free and open (Copernicus legal notice)",
                          "processing_baselines_used": baselines, "scenes": scenes},
        },
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    used = [s for s in scenes if s["used"]]
    print(f"Mining polygons OK (sha256 {digest[:12]}...). WorldCover tile {wc_info['crs']}.")
    print(f"Sentinel-2: {len(scenes)} scenes found, {len(used)} with cloud <= {s2['max_scene_cloud_pct']}%, "
          f"baselines {baselines}. Wrote {out / 'manifest.json'}")


# --------------------------------------------------------------------------- candidates
def assign_complexes(areas, fractions):
    """Give each mine complex to the split that is furthest below its share of total mining area."""
    total = sum(areas.values())
    got = {s: 0.0 for s in SPLITS}
    result = {}
    for cid, area in sorted(areas.items(), key=lambda kv: -kv[1]):
        split = max(SPLITS, key=lambda s: fractions[s] * total - got[s])
        result[cid] = split
        got[split] += area
    return result, {s: round(got[s] / total, 3) for s in SPLITS}


def cmd_candidates(cfg, out):
    import geopandas as gpd
    import rasterio
    import rasterio.transform
    from rasterio.features import rasterize
    from rasterio.windows import from_bounds
    from scipy.ndimage import binary_erosion, distance_transform_edt
    from shapely.geometry import box

    sp, sm = cfg["split"], cfg["sampling"]
    rng = np.random.default_rng(sp["seed"])
    bbox = cfg["aoi"]["bbox_lonlat"]
    lat_mid = (bbox[1] + bbox[3]) / 2
    px_m_y = 111320 * WC_PX_DEG
    px_m_x = px_m_y * math.cos(math.radians(lat_mid))

    # 1. WorldCover window (kept on its native grid; no resampling)
    with rasterio.open(cfg["worldcover"]["url"]) as src:
        win = from_bounds(*bbox, src.transform)
        wc = src.read(1, window=win)
        transform = src.window_transform(win)

    # 2. Mining polygons and mine complexes (polygons within the buffer distance are one complex)
    polys = gpd.read_file(out / "global_mining_polygons_v2.gpkg", bbox=tuple(bbox))
    polys = polys[polys.intersects(box(*bbox))].reset_index(drop=True)
    utm = polys.to_crs(32643)
    complexes = gpd.GeoSeries(utm.buffer(sp["mine_complex_buffer_m"]).union_all(), crs=32643) \
        .explode(index_parts=False).reset_index(drop=True)
    complex_area = {i: float(utm[utm.intersects(c)].area.sum() / 1e6) for i, c in enumerate(complexes)}
    complex_split, achieved = assign_complexes(complex_area, sp["fractions"])
    print(f"{len(polys)} mining polygons -> {len(complexes)} mine complexes; mining-area share per split: {achieved}")

    shape = wc.shape
    mine = rasterize(((g, 1) for g in polys.geometry), out_shape=shape, transform=transform, fill=0, dtype="uint8").astype(bool)
    complex_id = rasterize(((g, i + 1) for i, g in enumerate(complexes.to_crs(4326))),
                           out_shape=shape, transform=transform, fill=0, dtype="int32") - 1  # -1 = no complex

    # 3. Split map: 2 km blocks; blocks touching a complex take the complex's split
    by = max(1, round(sp["block_size_m"] / px_m_y))
    bx = max(1, round(sp["block_size_m"] / px_m_x))
    nby, nbx = math.ceil(shape[0] / by), math.ceil(shape[1] / bx)
    # Codes: 0/1/2 = index into SPLITS, EXCLUDED = block straddles complexes in different splits, FREE = unassigned
    EXCLUDED, FREE = 3, -1
    block_split = np.full((nby, nbx), FREE, dtype=np.int8)
    for iy in range(nby):
        for ix in range(nbx):
            ids = set(np.unique(complex_id[iy * by:(iy + 1) * by, ix * bx:(ix + 1) * bx]).tolist()) - {-1}
            splits = {SPLITS.index(complex_split[i]) for i in ids}
            if len(splits) == 1:
                block_split[iy, ix] = splits.pop()
            elif len(splits) > 1:
                block_split[iy, ix] = EXCLUDED
    free = [(iy, ix) for iy in range(nby) for ix in range(nbx) if block_split[iy, ix] == FREE]
    rng.shuffle(free)
    cuts = np.cumsum([round(sp["fractions"][s] * len(free)) for s in SPLITS])
    for n, (iy, ix) in enumerate(free):
        block_split[iy, ix] = min(int(np.searchsorted(cuts, n, side="right")), len(SPLITS) - 1)
    split_px = np.repeat(np.repeat(block_split, by, axis=0), bx, axis=1)[:shape[0], :shape[1]]

    # 4. Guard buffer: drop pixels close to a block of a different split
    guard_px = sp["guard_buffer_m"] / px_m_y
    near_other = np.zeros(shape, dtype=bool)
    for code in range(len(SPLITS)):
        outside = split_px != code
        dist = distance_transform_edt(outside)  # for pixels outside this split: distance to the nearest pixel in it
        near_other |= outside & (dist <= guard_px)
    usable = ~near_other & (split_px >= 0) & (split_px < len(SPLITS))

    # 5. Candidate pools (WorldCover/Maus are used ONLY to find candidates, never as labels)
    dist_to_mine_m = distance_transform_edt(~mine) * px_m_y
    erode = lambda m: binary_erosion(m, iterations=sm["edge_erosion_px"])
    pools = {
        "mining_disturbed": (erode(mine & (wc == 60)), "inside Maus v2 polygon AND WorldCover=60 (bare/sparse)"),
        "natural_barren": (erode(~mine & (wc == 60) & (dist_to_mine_m > sm["natural_barren_min_distance_from_mining_m"])),
                           f"WorldCover=60 AND > {sm['natural_barren_min_distance_from_mining_m']} m from any Maus v2 polygon"),
        "tree_cover": (erode(~mine & (wc == 10)), "WorldCover=10, outside mining polygons"),
        "shrub_grass": (erode(~mine & np.isin(wc, [20, 30])), "WorldCover in {20,30}, outside mining polygons"),
        "cropland": (erode(~mine & (wc == 40)), "WorldCover=40, outside mining polygons"),
        "built_up": (erode(~mine & (wc == 50)), "WorldCover=50, outside mining polygons"),
        "water": (erode(wc == 80), "WorldCover=80"),
    }

    # 6. Random points per class and split, at least min_point_spacing_m apart
    spacing_px = sm["min_point_spacing_m"] / px_m_y
    rows, summary = [], {}
    for cls, (pool, rule) in pools.items():
        for code, s in enumerate(SPLITS):
            ys, xs = np.nonzero(pool & usable & (split_px == code))
            order = rng.permutation(len(ys))
            taken, cells = [], {}
            for k in order:
                y, x = ys[k], xs[k]
                cy, cx = int(y // spacing_px), int(x // spacing_px)
                close = any(
                    (y - ty) ** 2 + (x - tx) ** 2 < spacing_px ** 2
                    for dy in (-1, 0, 1) for dx in (-1, 0, 1) for (ty, tx) in cells.get((cy + dy, cx + dx), [])
                )
                if close:
                    continue
                cells.setdefault((cy, cx), []).append((y, x))
                taken.append((y, x))
                if len(taken) >= sm["candidates_per_class_per_split"]:
                    break
            summary[f"{cls}/{s}"] = {"pool_px": int(len(ys)), "candidates": len(taken)}
            for y, x in taken:
                lon, lat = rasterio.transform.xy(transform, y, x)  # pixel centre
                cid = int(complex_id[y, x])
                rows.append({
                    "lon": round(lon, 6), "lat": round(lat, 6), "candidate_class": cls, "candidate_rule": rule,
                    "worldcover_class": int(wc[y, x]), "in_mining_polygon": bool(mine[y, x]),
                    "mine_complex_id": cid if cid >= 0 else "", "block_id": f"{int(y // by)}_{int(x // bx)}", "split": s,
                })
    for i, r in enumerate(rows):
        r["point_id"] = f"MR-{i:05d}"
        for col in ("verified_class", "verifier", "verification_date", "verification_imagery", "notes"):
            r[col] = ""

    out.mkdir(parents=True, exist_ok=True)
    with open(out / "candidates.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=POINT_COLUMNS)
        w.writeheader()
        w.writerows(rows)
    (out / "candidates_summary.json").write_text(json.dumps({
        "created_utc": utc_now(), "mine_complexes": len(complexes), "mining_area_share_per_split": achieved,
        "blocks": {"rows": nby, "cols": nbx, "excluded": int((block_split == EXCLUDED).sum()),
                   "per_split": {s: int((block_split == i).sum()) for i, s in enumerate(SPLITS)}},
        "per_class_split": summary,
        "warning": "candidate_class is a sampling stratum derived from WorldCover and Maus v2. It is NOT a label.",
    }, indent=1))
    print(f"Wrote {len(rows)} candidate points to {out / 'candidates.csv'}")
    for k, v in summary.items():
        print(f"  {k:<28} pool {v['pool_px']:>9} px -> {v['candidates']:>4} candidates")


# --------------------------------------------------------------------------- features
def cmd_features(cfg, out, limit=None):
    """Sample Sentinel-2 L2A at each candidate point: per-band median over clear observations."""
    import rasterio
    from pyproj import Transformer
    from pystac_client import Client

    s2 = cfg["sentinel2"]
    with open(out / "candidates.csv") as f:
        points = list(csv.DictReader(f))
    if limit:  # quick test: an evenly spread subset, so every class and split is represented
        points = points[::max(1, len(points) // limit)][:limit]
    period = f"{cfg['reference_period']['start']}/{cfg['reference_period']['end']}"
    items = [it for it in Client.open(s2["stac_url"]).search(
        collections=[s2["collection"]], bbox=cfg["aoi"]["bbox_lonlat"], datetime=period).items()
        if it.properties.get("eo:cloud_cover", 100) <= s2["max_scene_cloud_pct"]]
    print(f"{len(points)} points, {len(items)} scenes")

    bands = [b for b in s2["assets"] if b != "SCL"]
    invalid_scl = set(s2["scl_invalid_classes"])
    # obs[point_index][date] = {band: reflectance}; one observation per date per point
    obs = [dict() for _ in points]
    lons = np.array([float(p["lon"]) for p in points])
    lats = np.array([float(p["lat"]) for p in points])

    for n, it in enumerate(sorted(items, key=lambda i: i.properties["datetime"])):
        date = it.properties["datetime"][:10]
        west, south, east, north = it.bbox
        inside = np.nonzero((lons >= west) & (lons <= east) & (lats >= south) & (lats <= north))[0]
        inside = [i for i in inside if date not in obs[i]]  # skip dates already observed (duplicate granules)
        if not inside:
            continue
        values = {}
        for band, key in s2["assets"].items():
            asset = it.assets[key]
            rb = (asset.extra_fields.get("raster:bands") or [{}])[0]
            with rasterio.open(asset.href) as src:
                tf = Transformer.from_crs("EPSG:4326", src.crs, always_xy=True)
                xs, ys = tf.transform(lons[inside], lats[inside])
                raw = np.array([v[0] for v in src.sample(zip(xs, ys))], dtype="float64")
            if band == "SCL":
                values[band] = raw
                continue
            if "scale" not in rb or "offset" not in rb:
                sys.exit(f"{it.id}/{key} has no scale/offset metadata; refusing to guess the reflectance conversion.")
            nodata = rb.get("nodata", 0)
            refl = raw * rb["scale"] + rb["offset"]
            refl[raw == nodata] = np.nan  # no data stays missing; it is never filled in
            values[band] = refl
        for j, i in enumerate(inside):
            scl = values["SCL"][j]
            if scl in invalid_scl or any(np.isnan(values[b][j]) for b in bands):
                continue
            obs[i][date] = {b: float(values[b][j]) for b in bands}
        print(f"  [{n + 1}/{len(items)}] {it.id}: {len(inside)} points in footprint")

    rows = []
    for p, o in zip(points, obs):
        row = {"point_id": p["point_id"], "n_valid_obs": len(o), "dates": ";".join(sorted(o))}
        if len(o) >= s2["min_valid_observations"]:
            med = {b: float(np.median([d[b] for d in o.values()])) for b in bands}
            denom = med["B8"] + med["B4"]
            med["NDVI"] = (med["B8"] - med["B4"]) / denom if denom != 0 else float("nan")
            row.update({k: round(v, 5) for k, v in med.items()})
            row["feature_status"] = "ok"
        else:
            row.update({k: "" for k in FEATURES})
            row["feature_status"] = f"too few clear observations ({len(o)} < {s2['min_valid_observations']})"
        rows.append(row)
    with open(out / "features.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["point_id", *FEATURES, "n_valid_obs", "feature_status", "dates"])
        w.writeheader()
        w.writerows(rows)
    ok = sum(r["feature_status"] == "ok" for r in rows)
    print(f"Wrote {out / 'features.csv'}: {ok}/{len(rows)} points have features; the rest are left empty, not filled in.")


# --------------------------------------------------------------------------- assemble + check
def cmd_assemble(cfg, out):
    """Join verified labels with features. Rows without a human-verified class are excluded, not guessed."""
    with open(out / "candidates.csv") as f:
        cands = {r["point_id"]: r for r in csv.DictReader(f)}
    with open(out / "features.csv") as f:
        feats = {r["point_id"]: r for r in csv.DictReader(f)}
    allowed = set(cfg["classes"]) | {"reject"}
    rows, dropped = [], {"unverified": 0, "rejected_by_verifier": 0, "no_features": 0, "unknown_class": 0, "missing_verifier": 0}
    for pid, c in cands.items():
        vc = c["verified_class"].strip()
        if not vc:
            dropped["unverified"] += 1
            continue
        if vc not in allowed:
            dropped["unknown_class"] += 1
            continue
        if vc == "reject":
            dropped["rejected_by_verifier"] += 1
            continue
        if not (c["verifier"].strip() and c["verification_date"].strip() and c["verification_imagery"].strip()):
            dropped["missing_verifier"] += 1
            continue
        f_ = feats.get(pid)
        if not f_ or f_["feature_status"] != "ok":
            dropped["no_features"] += 1
            continue
        rows.append({"point_id": pid, "lon": c["lon"], "lat": c["lat"], "label": vc, "split": c["split"],
                     "spatial_group": c["mine_complex_id"] or f"block_{c['block_id']}",
                     **{k: f_[k] for k in FEATURES}, "n_valid_obs": f_["n_valid_obs"]})
    with open(out / "training_table.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["point_id", "lon", "lat", "label", "split", "spatial_group", *FEATURES, "n_valid_obs"])
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {len(rows)} verified rows to {out / 'training_table.csv'}; excluded: {dropped}")
    (out / "assemble_summary.json").write_text(json.dumps({"created_utc": utc_now(), "rows": len(rows), "excluded": dropped}, indent=1))


def cmd_check(cfg, out):
    need = cfg["sampling"]["min_verified_per_class_per_split"]
    with open(out / "training_table.csv") as f:
        rows = list(csv.DictReader(f))
    counts = {c: {s: 0 for s in SPLITS} for c in cfg["classes"]}
    groups = {s: set() for s in SPLITS}
    for r in rows:
        counts[r["label"]][r["split"]] += 1
        groups[r["split"]].add(r["spatial_group"])
    problems = []
    for c, by in counts.items():
        for s, n in by.items():
            if n < need:
                problems.append(f"{c}/{s}: {n} verified samples (< {need})")
    for a in SPLITS:
        for b in SPLITS:
            if a < b and groups[a] & groups[b]:
                problems.append(f"spatial groups shared between {a} and {b}: {sorted(groups[a] & groups[b])[:5]}")
    missing = sum(1 for r in rows if any(r[k] in ("", "nan") for k in FEATURES))
    if missing:
        problems.append(f"{missing} rows with missing feature values")
    status = "READY" if not problems else "BLOCKED"
    report = {"created_utc": utc_now(), "status": status, "min_required_per_class_per_split": need,
              "counts": counts, "problems": problems}
    (out / "readiness_report.json").write_text(json.dumps(report, indent=1))
    print(f"Status: {status}")
    for c, by in counts.items():
        print(f"  {c:<18} " + "  ".join(f"{s}={n:>4}" for s, n in by.items()))
    for p in problems[:20]:
        print("  -", p)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["manifest", "candidates", "features", "assemble", "check"])
    ap.add_argument("--config", default=HERE / "config.json", type=Path)
    ap.add_argument("--out", default=DEFAULT_OUT, type=Path)
    ap.add_argument("--limit", type=int, help="features: only process the first N points (for a quick test)")
    args = ap.parse_args()
    cfg = load_config(args.config)
    {"manifest": lambda: cmd_manifest(cfg, args.out),
     "candidates": lambda: cmd_candidates(cfg, args.out),
     "features": lambda: cmd_features(cfg, args.out, args.limit),
     "assemble": lambda: cmd_assemble(cfg, args.out),
     "check": lambda: cmd_check(cfg, args.out)}[args.step]()


if __name__ == "__main__":
    main()
