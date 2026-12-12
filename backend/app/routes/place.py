"""Check any place on Earth with recent satellite data (Microsoft Planetary Computer, no key).

What it reports, and what it does not:
- Latest clear Sentinel-2 image of the spot (true colour), for the map.
- Land and vegetation: mean NDVI over a 1 km box, the latest clear month against the same month a
  year earlier, and one value per month for the past year. Cloud, shadow and no-data pixels are
  left out using the scene classification layer; a box under 60 % clear is skipped.
  NDVI shows greenness and bare ground; it does not measure soil or water pollution.
- Methane: Sentinel-5P column methane over the last 30 days, pixels within 10 km against a
  30-100 km ring. Clouds often leave few or no readings, and that is said plainly.
- Groundwater: not observable from space, so no number is given.
- No forecast: no model has been trained or tested for an arbitrary place.
"""
import datetime as dt
import io
import threading
from concurrent.futures import ThreadPoolExecutor
from statistics import median
from typing import Dict, List, Optional

import h5py
import numpy as np
import requests
from fastapi import APIRouter, Query

router = APIRouter(prefix="/api/place", tags=["place"])

PC = "https://planetarycomputer.microsoft.com/api"
BOX_HALF_DEG = 0.0045  # about 1 km across
CLEAR_SCL = {4, 5, 6, 7, 11}
MIN_CLEAR = 0.6
SITE_KM, RING_MIN_KM, RING_MAX_KM = 10.0, 30.0, 100.0
METHANE_DAYS = 30
MAX_GRANULES = 24


# ---------- Sentinel-2 via Planetary Computer ----------
def s2_search(lat: float, lon: float, start: str, end: str, max_cloud: float) -> List[dict]:
    r = requests.post(f"{PC}/stac/v1/search", json={
        "collections": ["sentinel-2-l2a"], "intersects": {"type": "Point", "coordinates": [lon, lat]},
        "datetime": f"{start}/{end}", "query": {"eo:cloud_cover": {"lt": max_cloud}},
        "sortby": [{"field": "datetime", "direction": "desc"}], "limit": 200}, timeout=30)
    r.raise_for_status()
    return r.json().get("features", [])


def _box(lat: float, lon: float) -> dict:
    d = BOX_HALF_DEG
    return {"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [[
        [lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]]}}


def box_stats(item_id: str, lat: float, lon: float, expression: Optional[str] = None,
              categorical_asset: Optional[str] = None) -> dict:
    params = {"collection": "sentinel-2-l2a", "item": item_id}
    if categorical_asset:
        params.update({"assets": categorical_asset, "categorical": "true"})
    else:
        params.update({"expression": expression, "asset_as_band": "true"})
    r = requests.post(f"{PC}/data/v1/item/statistics", params=params, json=_box(lat, lon), timeout=30)
    r.raise_for_status()
    return next(iter(r.json()["properties"]["statistics"].values()))


def _ndvi_expression(scene: dict) -> str:
    # Since 2022 the pixel values carry a +1000 offset; the item says so as offset -0.1
    offset = (scene["assets"]["B04"].get("raster:bands") or [{}])[0].get("offset", 0) or 0
    if abs(offset + 0.1) < 1e-9:
        return "(B08-B04)/(B08+B04-2000)"
    return "(B08-B04)/(B08+B04)"


def _clear_ndvi(scene: dict, lat: float, lon: float) -> Optional[dict]:
    scl = box_stats(scene["id"], lat, lon, categorical_asset="SCL")
    counts, classes = scl["histogram"]
    total = sum(counts)
    clear = sum(c for c, k in zip(counts, classes) if int(k) in CLEAR_SCL)
    frac = clear / total if total else 0.0
    if frac < MIN_CLEAR:
        return None
    mean = box_stats(scene["id"], lat, lon, expression=_ndvi_expression(scene))["mean"]
    return {"date": scene["properties"]["datetime"][:10], "value": round(float(mean), 4), "clear_fraction": round(frac, 2)}


def _vegetation(lat: float, lon: float) -> dict:
    today = dt.date.today()
    scenes = s2_search(lat, lon, (today - dt.timedelta(days=400)).isoformat(), today.isoformat(), 40)
    # The least cloudy scene of each month, newest months first
    by_month: Dict[str, dict] = {}
    for s in scenes:
        m = s["properties"]["datetime"][:7]
        if m not in by_month or s["properties"]["eo:cloud_cover"] < by_month[m]["properties"]["eo:cloud_cover"]:
            by_month[m] = s
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(lambda s: _safe(_clear_ndvi, s, lat, lon), by_month.values()))
    series = sorted([r for r in results if r], key=lambda r: r["date"])
    recent = series[-1] if series else None
    year_ago = None
    if recent:
        target = (dt.date.fromisoformat(recent["date"]) - dt.timedelta(days=365)).isoformat()[:7]
        year_ago = next((r for r in series if r["date"][:7] == target), None)
    return {
        "evidence": "OBSERVED",
        "area": "1 km square around the point",
        "recent": recent,
        "year_ago": year_ago,
        "change": round(recent["value"] - year_ago["value"], 4) if recent and year_ago else None,
        "series": series,
        "note": "NDVI: about 0.1 or less is bare ground, rock or water; 0.2-0.5 sparse plants; above 0.6 dense vegetation. "
                "It shows greenness and stripped ground, not soil or water pollution.",
    }


def _imagery(lat: float, lon: float) -> Optional[dict]:
    today = dt.date.today()
    scenes = s2_search(lat, lon, (today - dt.timedelta(days=120)).isoformat(), today.isoformat(), 20)
    if not scenes:
        return None
    s = scenes[0]
    return {
        "item": s["id"],
        "date": s["properties"]["datetime"][:10],
        "cloud_pct": round(float(s["properties"]["eo:cloud_cover"]), 1),
        "tiles": f"{PC}/data/v1/item/tiles/WebMercatorQuad/{{z}}/{{x}}/{{y}}@1x?collection=sentinel-2-l2a"
                 f"&item={s['id']}&assets=visual&asset_bidx=visual%7C1%2C2%2C3&nodata=0",
        "source": "Copernicus Sentinel-2 L2A via Microsoft Planetary Computer",
    }


# ---------- Sentinel-5P methane ----------
class _RangeFile:
    """Reads only the byte ranges h5py asks for (about 4 MB of a 75 MB file)."""
    BLOCK = 1 << 20

    def __init__(self, url, session):
        self.url, self.s, self.pos, self.blocks = url, session, 0, {}
        r = session.head(url, timeout=20)
        r.raise_for_status()
        self.size = int(r.headers["Content-Length"])

    def _block(self, i):
        if i not in self.blocks:
            start = i * self.BLOCK
            r = self.s.get(self.url, headers={"Range": f"bytes={start}-{min(start + self.BLOCK, self.size) - 1}"}, timeout=20)
            r.raise_for_status()
            self.blocks[i] = r.content
        return self.blocks[i]

    def read(self, n=-1):
        n = self.size - self.pos if n < 0 else n
        out, end = bytearray(), min(self.pos + n, self.size)
        while self.pos < end:
            i, off = divmod(self.pos, self.BLOCK)
            chunk = self._block(i)[off:off + (end - self.pos)]
            out += chunk
            self.pos += len(chunk)
        return bytes(out)

    def readinto(self, b):
        data = self.read(len(b))
        b[:len(data)] = data
        return len(data)

    def seek(self, offset, whence=0):
        self.pos = offset if whence == 0 else (self.pos + offset if whence == 1 else self.size + offset)
        return self.pos

    def tell(self):
        return self.pos

    def seekable(self):
        return True

    def readable(self):
        return True


_local = threading.local()


def _session():
    if not hasattr(_local, "s"):
        _local.s = requests.Session()
    return _local.s


def _read_granule(url: str, lat: float, lon: float) -> Optional[dict]:
    with h5py.File(_RangeFile(url, _session()), "r") as h:
        p = h["PRODUCT"]
        la, lo = p["latitude"][0], p["longitude"][0]
        ch4, qa = p["methane_mixing_ratio_bias_corrected"][0], p["qa_value"][0]
    good = (qa >= 50) & (ch4 < 1e30) & np.isfinite(ch4)
    dist = np.hypot((la - lat) * 111.0, (lo - lon) * 111.0 * np.cos(np.radians(lat)))
    site, ring = ch4[good & (dist <= SITE_KM)], ch4[good & (dist >= RING_MIN_KM) & (dist <= RING_MAX_KM)]
    if site.size == 0 or ring.size < 10:
        return None
    return {"site_ppb": float(site.mean()), "background_ppb": float(np.median(ring))}


def methane_readings(lat: float, lon: float, days: int) -> List[dict]:
    end = dt.date.today()
    r = requests.post(f"{PC}/stac/v1/search", json={
        "collections": ["sentinel-5p-l2-netcdf"], "intersects": {"type": "Point", "coordinates": [lon, lat]},
        "datetime": f"{(end - dt.timedelta(days=days)).isoformat()}/{end.isoformat()}",
        "query": {"s5p:product_name": {"eq": "ch4"}, "s5p:processing_mode": {"eq": "OFFL"}},
        "sortby": [{"field": "datetime", "direction": "desc"}], "limit": MAX_GRANULES}, timeout=30)
    r.raise_for_status()
    granules = r.json().get("features", [])[:MAX_GRANULES]
    if not granules:
        return []
    token = requests.get(f"{PC}/sas/v1/token/sentinel-5p-l2-netcdf", timeout=20).json()["token"]

    def one(g):
        reading = _safe(_read_granule, f"{g['assets']['ch4']['href'].split('?')[0]}?{token}", lat, lon)
        return {"date": g["properties"]["datetime"][:10], **reading} if reading else None

    with ThreadPoolExecutor(max_workers=12) as pool:
        return [x for x in pool.map(one, granules) if x]


def _methane(lat: float, lon: float) -> dict:
    readings = methane_readings(lat, lon, METHANE_DAYS)
    if not readings:
        return {"available": False, "evidence": "OBSERVED",
                "reason": f"No clear Sentinel-5P methane readings near this point in the last {METHANE_DAYS} days "
                          "(clouds, haze, water or snow often block it)."}
    site = [r["site_ppb"] for r in readings]
    excess = [r["site_ppb"] - r["background_ppb"] for r in readings]
    return {
        "available": True,
        "evidence": "OBSERVED",
        "window_days": METHANE_DAYS,
        "days_with_a_reading": len(readings),
        "site_ppb": round(sum(site) / len(site), 1),
        "regional_ppb": round(median(r["background_ppb"] for r in readings), 1),
        "local_excess_ppb": round(sum(excess) / len(excess), 1),
        "readings": sorted(readings, key=lambda r: r["date"]),
        "note": "Column-average methane. One pixel is about 5.5 x 7 km, so this is the area around the point, "
                "not a single source. The local excess compares it with a 30-100 km ring.",
    }


def _safe(fn, *args):
    try:
        return fn(*args)
    except Exception:  # one unreadable scene or granule must not sink the whole report
        return None


PARTS = ("imagery", "vegetation", "methane")


@router.get("")
def place_report(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    parts: Optional[str] = Query(None, description="Comma-separated: imagery, vegetation, methane. Default: all."),
):
    # Methane takes much longer than the rest, so the page asks for it separately
    wanted = {p.strip() for p in parts.split(",")} & set(PARTS) if parts else set(PARTS)
    jobs = {"imagery": (_safe, _imagery), "vegetation": (lambda f, *a: f(*a), _vegetation), "methane": (_safe, _methane)}
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {k: pool.submit(jobs[k][0], jobs[k][1], lat, lon) for k in PARTS if k in wanted}
        got = {k: f.result() for k, f in futures.items()}
    if "methane" in wanted and got.get("methane") is None:
        got["methane"] = {"available": False, "evidence": "OBSERVED", "reason": "The methane service did not answer. Try again later."}
    report = {
        "location": {"lat": lat, "lon": lon},
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        **got,
    }
    if wanted == set(PARTS) or "vegetation" in wanted:
        report.update(_fixed_notes())
    return report


def _fixed_notes() -> dict:
    return {
        "groundwater": {
            "available": False,
            "reason": "Groundwater quality cannot be measured by satellite: it is underground and needs water samples. "
                      "Upload lab or CGWB results in AquaTrace to analyse real measurements.",
        },
        "future": {"available": False,
                   "reason": "No forecast is given for an arbitrary place: no model has been trained and tested there."},
        "limitations": [
            "Satellite readings describe the area around the point, not a single building or well.",
            "Cloud cover can leave months without a clear reading.",
            "Nothing here is a certification of safety or a regulatory finding.",
        ],
    }
