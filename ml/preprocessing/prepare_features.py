"""Export feature tables from the TerraSentinel database for offline ML work.

Usage:
    cd backend
    python ..\\ml\\preprocessing\\prepare_features.py

Outputs CSVs under data/processed/:
- methane_features.csv  : landfill characteristics + latest CH4 indicator
- aqua_features.csv     : latest water-quality indicators per well
- mine_features.csv     : NDVI / NDWI history per mining area
"""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "processed"))


def main() -> None:
    import pandas as pd

    from app.database.session import SessionLocal
    from app.models import LandfillSite, MonitoredSite
    from app.services.observation_service import history, latest_by_parameter

    os.makedirs(OUT_DIR, exist_ok=True)
    db = SessionLocal()
    try:
        methane_rows, aqua_rows, mine_rows = [], [], []
        for site in db.query(MonitoredSite).all():
            latest = latest_by_parameter(db, site.id)
            if site.module == "methane":
                landfill = db.get(LandfillSite, site.id)
                methane_rows.append({
                    "site_id": site.id, "name": site.name,
                    "methane_ppb": latest.get("CH4", {}).get("value"),
                    "dump_area_ha": float(landfill.area_hectares) if landfill and landfill.area_hectares else None,
                    "has_gas_collection": bool(landfill.has_gas_collection) if landfill else None,
                })
            elif site.module == "aqua":
                row = {"site_id": site.id, "name": site.name}
                for p in ["pH", "TDS", "conductivity", "nitrate", "fluoride", "arsenic", "iron", "chloride"]:
                    row[p] = latest.get(p, {}).get("value")
                aqua_rows.append(row)
            else:
                ndvi = history(db, site.id, "NDVI")
                mine_rows.append({
                    "site_id": site.id, "name": site.name,
                    "ndvi_first": ndvi[0]["value"] if ndvi else None,
                    "ndvi_last": ndvi[-1]["value"] if ndvi else None,
                    "ndwi_last": latest.get("NDWI", {}).get("value"),
                    "bare_soil_fraction": latest.get("bare_soil_fraction", {}).get("value"),
                })

        for name, rows in (("methane", methane_rows), ("aqua", aqua_rows), ("mine", mine_rows)):
            df = pd.DataFrame(rows)
            path = os.path.join(OUT_DIR, f"{name}_features.csv")
            df.to_csv(path, index=False)
            print(f"wrote {path} ({len(df)} rows)")
    finally:
        db.close()


if __name__ == "__main__":
    main()