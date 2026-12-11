import csv
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
from app.models import SiteInfo

DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parent.parent / "data"))


def load_sites(module: Optional[str] = None) -> List[SiteInfo]:
    sites_file = DATA_DIR / "sites.json"
    if not sites_file.exists():
        return []
    with open(sites_file, "r", encoding="utf-8") as f:
        raw = json.load(f)
    sites = [SiteInfo(**item) for item in raw]
    if module:
        sites = [s for s in sites if s.module == module]
    return sites


def get_site_dir(site_id: str) -> Path:
    site_dir = DATA_DIR / site_id
    if not site_dir.exists() or not site_dir.is_dir():
        raise FileNotFoundError(f"Site '{site_id}' not found")
    return site_dir


def load_meta(site_id: str) -> Dict[str, Any]:
    meta_file = get_site_dir(site_id) / "meta.json"
    with open(meta_file, "r", encoding="utf-8") as f:
        return json.load(f)


def load_wells(site_id: str) -> List[Dict[str, Any]]:
    wells_file = get_site_dir(site_id) / "wells.csv"
    rows = []
    with open(wells_file, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            def _opt_float(val: str) -> Optional[float]:
                return float(val) if val is not None and val.strip() != "" else None

            rows.append({
                "well_id": r["well_id"],
                "lat": float(r["lat"]),
                "lon": float(r["lon"]),
                "sample_date": r["sample_date"],
                "values": {
                    "ph": _opt_float(r.get("ph", "")),
                    "tds": _opt_float(r.get("tds", "")),
                    "nitrate": _opt_float(r.get("nitrate", "")),
                    "fluoride": _opt_float(r.get("fluoride", "")),
                    "arsenic": _opt_float(r.get("arsenic", "")),
                    "lead": _opt_float(r.get("lead", "")),
                },
                "evidence_class": r.get("evidence_class", "SYNTHETIC"),
                "source": r.get("source", "Unknown"),
            })
    return rows


def load_methane_series(site_id: str) -> List[Dict[str, Any]]:
    csv_file = get_site_dir(site_id) / "methane_series.csv"
    rows = []
    with open(csv_file, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            rows.append({
                "date": r["date"],
                "xch4_ppb": float(r["xch4_ppb"]),
                "qa_value": float(r["qa_value"]),
                "evidence_class": r.get("evidence_class", "SYNTHETIC"),
                "source": r.get("source", "Unknown"),
            })
    return rows


def load_geojson(site_id: str, filename: str) -> Dict[str, Any]:
    gj_file = get_site_dir(site_id) / filename
    with open(gj_file, "r", encoding="utf-8") as f:
        return json.load(f)


def load_interventions() -> List[Dict[str, Any]]:
    csv_file = DATA_DIR / "interventions.csv"
    items = []
    with open(csv_file, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            items.append({
                "id": r["id"],
                "name": r["name"],
                "module": r["module"],
                "site": r["site"],
                "cost_inr": int(r["cost_inr"]),
                "urgency": int(r["urgency"]),
                "impact": int(r["impact"]),
                "confidence": int(r["confidence"]),
                "feasibility": int(r["feasibility"]),
                "basis": r["basis"],
            })
    return items
