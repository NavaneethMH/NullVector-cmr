"""Fetch real Sentinel-5P methane (XCH4) over the Bengaluru landfill, one row per day.

What it does, in plain steps:
1. Find every Sentinel-5P TROPOMI methane pass over the landfill on Microsoft Planetary
   Computer (free; it hands out a short-lived read token, no account needed).
2. From each file, read only four arrays (latitude, longitude, methane, quality), about
   1 MB of an 11 MB file, straight from the cloud.
3. Keep pixels with quality >= 0.5 (the product guide's advice for methane).
4. "Site" = pixels whose centre is within 7 km of the landfill. One TROPOMI pixel is about
   5.5 x 7 km, so this is roughly the pixel over the landfill and its neighbours.
   "Background" = pixels 20-80 km away. Site minus background removes the region-wide
   rise and seasonal swing, leaving the local excess.
5. Save one row per day. Run again at any time: only new days are fetched.

    python scripts/live_data/fetch_landfill_methane.py
"""
import csv
import datetime as dt
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import threading

import h5py
import requests
import numpy as np
import planetary_computer as pc
from pystac_client import Client

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "live" / "landfill_methane_daily.csv"
LAT, LON = 13.1005, 77.6512  # Mittaganahalli-Bellahalli landfill
SITE_KM, BG_MIN_KM, BG_MAX_KM = 7.0, 20.0, 80.0
QA_MIN = 50  # stored as 0-100
START = "2019-01-01"
FIELDS = ["date", "site_ppb", "n_site", "background_ppb", "n_background", "enhancement_ppb", "granules"]


def distances_km(lat, lon):
    return np.hypot((lat - LAT) * 111.0, (lon - LON) * 111.0 * np.cos(np.radians(LAT)))


class RangeFile:
    """A read-only file over HTTP that fetches only the byte ranges h5py asks for.

    Each thread keeps its own connection, every request has a timeout, and blocks are
    cached only while one file is open, so memory is freed after each pass.
    """
    BLOCK = 1 << 20

    def __init__(self, url, session):
        self.url, self.s, self.pos, self.blocks = url, session, 0, {}
        r = session.head(url, timeout=30)
        r.raise_for_status()
        self.size = int(r.headers["Content-Length"])

    def _block(self, i):
        if i not in self.blocks:
            start = i * self.BLOCK
            end = min(start + self.BLOCK, self.size) - 1
            r = self.s.get(self.url, headers={"Range": f"bytes={start}-{end}"}, timeout=30)
            r.raise_for_status()
            self.blocks[i] = r.content
        return self.blocks[i]

    def read(self, n=-1):
        if n < 0:
            n = self.size - self.pos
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


def read_granule(href):
    # Sign right before reading: tokens last about an hour, and a full run takes longer
    url = pc.sign(href.split("?")[0])
    with h5py.File(RangeFile(url, _session()), "r") as h:
        p = h["PRODUCT"]
        lat, lon = p["latitude"][0], p["longitude"][0]
        ch4 = p["methane_mixing_ratio_bias_corrected"][0]
        qa = p["qa_value"][0]
    good = (qa >= QA_MIN) & (ch4 < 1e30) & np.isfinite(ch4)
    d = distances_km(lat, lon)
    return ch4[good & (d <= SITE_KM)], ch4[good & (d >= BG_MIN_KM) & (d <= BG_MAX_KM)]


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

    cat = Client.open("https://planetarycomputer.microsoft.com/api/stac/v1", modifier=pc.sign_inplace)
    # Today's passes may still be arriving, so stop at yesterday
    end = (dt.date.today() - dt.timedelta(days=1)).isoformat()
    items = [it for it in cat.search(collections=["sentinel-5p-l2-netcdf"],
                                     intersects={"type": "Point", "coordinates": [LON, LAT]},
                                     datetime=f"{START}/{end}",
                                     query={"s5p:product_name": {"eq": "ch4"},
                                            "s5p:processing_mode": {"eq": "OFFL"}}).items()
             if it.datetime.date().isoformat() not in done]
    days = defaultdict(list)
    for it in items:
        days[it.datetime.date().isoformat()].append(it)
    ordered = sorted(days)
    print(f"{len(done)} days already saved; reading {len(items)} passes on {len(ordered)} new days", flush=True)

    total_rows, total_failed = 0, 0
    # Save every 100 days, so an interrupted run keeps what it already read
    for b in range(0, len(ordered), 100):
        batch = ordered[b:b + 100]
        rows, failed = _read_days(batch, days)
        total_failed += failed
        _append(rows)
        total_rows += len(rows)
        print(f"  {min(b + 100, len(ordered))}/{len(ordered)} days", flush=True)
    _rewrite_sorted(OUT)
    print(f"Saved {total_rows} days, {total_failed} passes failed (rerun to retry them) -> {OUT}")


def _read_days(batch, days):
    site, bg, count, bad = defaultdict(list), defaultdict(list), defaultdict(int), set()
    failed = 0
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {pool.submit(read_granule, it.assets["ch4"].href): (d, it) for d in batch for it in days[d]}
        for fut in as_completed(futures):
            d, it = futures[fut]
            try:
                s, b = fut.result()
                site[d].append(s)
                bg[d].append(b)
                count[d] += 1
            except Exception as exc:
                failed += 1
                bad.add(d)  # leave the whole day out, so a rerun fetches it again complete
                print(f"  skipped {it.id}: {exc}", file=sys.stderr)
    rows = []
    for d in batch:
        if d in bad or not count[d]:
            continue
        s = np.concatenate(site[d]) if site[d] else np.array([])
        b = np.concatenate(bg[d]) if bg[d] else np.array([])
        row = {"date": d, "n_site": int(s.size), "n_background": int(b.size), "granules": count[d],
               "site_ppb": "", "background_ppb": "", "enhancement_ppb": ""}
        if s.size:
            row["site_ppb"] = round(float(s.mean()), 2)
        if b.size >= 10:
            row["background_ppb"] = round(float(np.median(b)), 2)
        if s.size and b.size >= 10:
            row["enhancement_ppb"] = round(row["site_ppb"] - row["background_ppb"], 2)
        rows.append(row)
    return rows, failed


def _append(rows):
    write_header = not OUT.exists()
    with OUT.open("a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if write_header:
            w.writeheader()
        w.writerows(rows)


if __name__ == "__main__":
    main()
