"""Fetch real Sentinel-2 vegetation (NDVI) for one mapped mine, scene by scene.

What it does, in plain steps:
1. Take one real mining polygon (Maus et al. 2022, v2) from the GeoPackage in raw_data.
2. Find every Sentinel-2 L2A pass over it on Earth Search (free, no key needed).
3. For each pass, read only the red, near-infrared and scene-classification (SCL) pixels
   inside the polygon, at 20 m, straight from the cloud files.
4. Drop cloud, shadow and no-data pixels using SCL. Skip a pass if under 60 % of the
   polygon is clear, because a partly cloudy average is biased.
5. Save the mean NDVI of the clear pixels, one row per date, to a CSV.

Run again at any time: it only fetches dates it has not seen yet.

    python scripts/live_data/fetch_mine_ndvi.py
"""
import csv
import json
import datetime as dt
import sqlite3
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import rasterio
from pystac_client import Client
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom
from rasterio.windows import from_bounds
from shapely import wkb
from shapely.geometry import mapping, shape

ROOT = Path(__file__).resolve().parents[2]
GPKG = ROOT / "raw_data" / "mineregen" / "global_mining_polygons_v2.gpkg"
OUT = ROOT / "data" / "live" / "mine_ndvi_scenes.csv"
# The outline is saved here once, so later runs (and the scheduled job) do not need the
# 130 MB GeoPackage, which is not in git
OUTLINE = ROOT / "data" / "live" / "mine_outline.geojson"
POLYGON_FID = 5748  # Largest mapped mine near Ballari (about 45 km²)
START = "2017-01-01"
STAC = "https://earth-search.aws.element84.com/v1"
# The newer collection is reprocessed and consistent; the older one fills its 2022 gap
COLLECTIONS = ["sentinel-2-c1-l2a", "sentinel-2-l2a"]
CLEAR_SCL = {4, 5, 6, 7, 11}  # vegetation, bare soil, water, unclassified, snow
MIN_CLEAR = 0.6
FIELDS = ["date", "item_id", "collection", "ndvi_mean", "ndvi_median", "clear_fraction", "n_clear"]


def load_polygon(fid: int):
    """The mine outline: from the saved GeoJSON if present, else from the GeoPackage."""
    if OUTLINE.exists():
        return shape(json.loads(OUTLINE.read_text())["features"][0]["geometry"])
    poly = _polygon_from_gpkg(fid)
    OUTLINE.parent.mkdir(parents=True, exist_ok=True)
    OUTLINE.write_text(json.dumps({"type": "FeatureCollection", "features": [{
        "type": "Feature", "geometry": mapping(poly),
        "properties": {"source": "Maus et al. 2022, global mining polygons v2, doi:10.1594/PANGAEA.942325",
                       "licence": "CC BY-SA 4.0", "fid": fid}}]}))
    return poly


def _polygon_from_gpkg(fid: int):
    """Read one polygon from the GeoPackage with plain sqlite (no GDAL vector driver needed)."""
    con = sqlite3.connect(GPKG)
    blob = con.execute("select geom from mining_polygons where fid = ?", (fid,)).fetchone()[0]
    # GeoPackage geometry = 8-byte header + optional envelope + standard WKB
    flags = blob[3]
    envelope_bytes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 0b111]
    return wkb.loads(bytes(blob[8 + envelope_bytes:]))


def read_band(href, bounds_utm, out_shape, scale=None, offset=None):
    with rasterio.open(href) as src:
        win = from_bounds(*bounds_utm, transform=src.transform)
        arr = src.read(1, window=win, out_shape=out_shape, boundless=True, fill_value=0,
                       resampling=rasterio.enums.Resampling.nearest)
    if scale is None:
        return arr
    return arr.astype("float32") * scale + (offset or 0.0)


def band_scaling(asset, item):
    rb = (asset.extra_fields.get("raster:bands") or [{}])[0]
    offset = rb.get("offset", 0.0)
    # The older Earth Search collection already subtracted the 2022 brightness offset from
    # the pixel values and says so here. Applying the listed offset again would double it
    # and push NDVI up by 0.1-0.3 (checked on dates present in both collections).
    if item.properties.get("earthsearch:boa_offset_applied"):
        offset = 0.0
    return rb.get("scale", 0.0001), offset


def process(item, geom_ll):
    epsg = item.properties.get("proj:epsg") or int(item.properties["proj:code"].split(":")[1])
    geom = transform_geom("EPSG:4326", f"EPSG:{epsg}", geom_ll)
    xs = [p[0] for ring in geom["coordinates"] for p in ring] if geom["type"] == "Polygon" else \
        [p[0] for poly in geom["coordinates"] for ring in poly for p in ring]
    ys = [p[1] for ring in geom["coordinates"] for p in ring] if geom["type"] == "Polygon" else \
        [p[1] for poly in geom["coordinates"] for ring in poly for p in ring]
    b = (min(xs), min(ys), max(xs), max(ys))
    res = 20.0
    w, h = int(np.ceil((b[2] - b[0]) / res)), int(np.ceil((b[3] - b[1]) / res))
    transform = rasterio.transform.from_origin(b[0], b[3], res, res)
    inside = ~geometry_mask([geom], out_shape=(h, w), transform=transform)
    b = (b[0], b[3] - h * res, b[0] + w * res, b[3])

    scl = read_band(item.assets["scl"].href, b, (h, w))
    red = read_band(item.assets["red"].href, b, (h, w), *band_scaling(item.assets["red"], item))
    nir = read_band(item.assets["nir"].href, b, (h, w), *band_scaling(item.assets["nir"], item))

    clear = inside & np.isin(scl, list(CLEAR_SCL))
    frac = clear.sum() / max(inside.sum(), 1)
    row = {"date": item.datetime.date().isoformat(), "item_id": item.id, "collection": item.collection_id,
           "clear_fraction": round(float(frac), 3), "n_clear": int(clear.sum()), "ndvi_mean": "", "ndvi_median": ""}
    if frac >= MIN_CLEAR:
        denom = nir + red
        ok = clear & (denom > 0)
        ndvi = (nir[ok] - red[ok]) / denom[ok]
        ndvi = ndvi[(ndvi >= -1) & (ndvi <= 1)]
        if ndvi.size:
            row["ndvi_mean"] = round(float(ndvi.mean()), 4)
            row["ndvi_median"] = round(float(np.median(ndvi)), 4)
    return row


def _rewrite_sorted(path):
    """Keep the file in date order however many times the script has been run."""
    with path.open() as f:
        rows = list(csv.DictReader(f))
    rows.sort(key=lambda r: r["date"])
    with path.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if OUT.exists():
        with OUT.open() as f:
            done = {r["date"] for r in csv.DictReader(f)}

    poly = load_polygon(POLYGON_FID)
    geom_ll = mapping(poly)
    today = dt.date.today().isoformat()
    cat = Client.open(STAC)
    by_date = {}
    for col in COLLECTIONS:
        for it in cat.search(collections=[col], intersects=geom_ll, datetime=f"{START}/{today}",
                             query={"eo:cloud_cover": {"lt": 70}}).items():
            d = it.datetime.date().isoformat()
            if d in done:
                continue
            # Prefer the newer collection when both have the same date
            if d not in by_date or (by_date[d].collection_id != COLLECTIONS[0] and col == COLLECTIONS[0]):
                by_date[d] = it
    todo = sorted(by_date.values(), key=lambda i: i.datetime)
    print(f"{len(done)} dates already saved; fetching {len(todo)} new passes", flush=True)

    rows, failed = [], 0
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES",
                      GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2"):
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = {pool.submit(process, it, geom_ll): it for it in todo}
            for n, fut in enumerate(as_completed(futures), 1):
                try:
                    rows.append(fut.result())
                except Exception as exc:  # one bad file should not stop the run
                    failed += 1
                    print(f"  skipped {futures[fut].id}: {exc}", file=sys.stderr)
                if n % 50 == 0:
                    print(f"  {n}/{len(todo)}", flush=True)

    write_header = not OUT.exists()
    with OUT.open("a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if write_header:
            w.writeheader()
        for r in sorted(rows, key=lambda r: r["date"]):
            w.writerow(r)
    _rewrite_sorted(OUT)
    usable = sum(1 for r in rows if r["ndvi_mean"] != "")
    print(f"Saved {len(rows)} passes ({usable} clear enough), {failed} failed -> {OUT}")


if __name__ == "__main__":
    main()
