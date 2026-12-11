"""End-to-end API smoke test for TerraSentinel.

Hits every documented endpoint against a running backend and prints
PASS/FAIL per check. Also verifies error handling (404 / 422).

Usage (Windows):
    python scripts\\api_smoke.py
    # or with a custom backend:
    set TERRASENTINEL_API=http://127.0.0.1:8000/api/v1
"""

import json
import os
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("TERRASENTINEL_API", "http://127.0.0.1:8000/api/v1")
results = []


def call(method: str, path: str, body=None, expect=200):
    url = f"{BASE}{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method,
                                 headers={"Content-Type": "application/json"} if data else {})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            status = resp.status
            payload = resp.read()
    except urllib.error.HTTPError as exc:
        status = exc.code
        payload = exc.read()
    ok = status == expect
    results.append((ok, f"{method:4} {path:52} -> {status} (expected {expect})"))
    try:
        return json.loads(payload)
    except Exception:
        return payload


def main() -> int:
    # health & sites
    call("GET", "/health")
    call("GET", "/health/live")
    sites = call("GET", "/sites")
    call("GET", "/sites/regions")
    site_id = sites[0]["id"] if sites else None
    call("GET", f"/sites/{site_id}")
    call("GET", "/sites/999999", expect=404)

    # command center
    call("GET", "/command-center/overview")
    call("GET", "/command-center/hotspots?min_score=50")
    call("GET", "/command-center/hotspot-clusters?eps_km=150")
    call("GET", "/command-center/priority-ranking?limit=5")

    # methane
    landfills = call("GET", "/methane/landfills")
    call("GET", "/methane/model-metrics")
    m_id = landfills[0]["site_id"] if landfills else None
    call("GET", f"/methane/sites/{m_id}")
    call("POST", f"/methane/sites/{m_id}/analyze")
    call("POST", "/methane/predict", {"site_id": m_id, "methane_ppb": 800, "wind_speed": 2,
                                     "temperature_c": 30, "dump_area_ha": 40, "has_gas_collection": False,
                                     "cover_quality": 0.4, "years_operational": 15, "waste_volume_tons": 200000})
    call("POST", "/methane/predict", {"site_id": m_id}, expect=200)  # all-optional features

    # aqua
    wells = call("GET", "/aqua/wells")
    call("GET", "/aqua/model-metrics")
    a_id = wells[0]["site_id"] if wells else None
    call("GET", f"/aqua/sites/{a_id}")
    call("POST", f"/aqua/sites/{a_id}/analyze")
    call("GET", "/aqua/interpolation")
    call("POST", "/aqua/predict", {"site_id": a_id, "ph": 7, "tds": 900, "conductivity": 1400,
                                  "nitrate": 40, "fluoride": 1.4, "arsenic": 0.03, "iron": 0.6, "chloride": 200})

    # mine
    mines = call("GET", "/mine/mines")
    call("GET", "/mine/model-metrics")
    mi_id = mines[0]["site_id"] if mines else None
    call("GET", f"/mine/sites/{mi_id}")
    call("POST", f"/mine/sites/{mi_id}/analyze")
    call("POST", "/mine/classify", {"nir": 0.32, "red": 0.18, "green": 0.14,
                                    "bare_fraction": 0.25, "disturbance_fraction": 0.15})
    call("POST", "/mine/assess", {"site_id": mi_id, "ndvi_current": 0.2, "ndvi_prior": 0.4,
                                  "bare_soil_fraction": 0.6, "water_fraction": 0.0,
                                  "mining_disturbance_fraction": 0.5, "slope_deg": 18,
                                  "rainfall_mm": 900, "years_since_closure": 4})

    # models
    call("GET", "/models/cards")
    call("GET", "/models/registry")

    # sentinel ai
    for q in [
        "Which monitored location needs attention first?",
        "Which landfill has the highest methane-related risk?",
        "Where should groundwater sampling be prioritised?",
        "Which mining location needs restoration first?",
        "What environmental risks are increasing?",
        "What interventions can be implemented within a budget of 50 lakh?",
        "Explain why the top location is high risk",
        "Give me a summary of the environmental status",
    ]:
        call("POST", "/sentinel-ai/query", {"query": q})
    call("GET", "/sentinel-ai/tools")

    # optimizer
    call("POST", "/optimizer/run", {"budget": 5_000_000})
    call("POST", "/optimizer/run", {"budget": -1}, expect=422)
    call("GET", "/optimizer/curve")
    call("POST", "/optimizer/what-if", {"budget": 3_000_000, "methane_weight": 1.5,
                                        "aqua_weight": 1.0, "mine_weight": 0.8,
                                        "intervention_efficiency_delta": 0.1})
    call("GET", "/optimizer/runs")

    # reports
    html_report = call("POST", "/reports/generate", {"format": "html", "title": "Smoke Report"})
    call("POST", "/reports/generate", {"format": "csv"})
    call("POST", "/reports/generate", {"format": "pdf"})
    call("GET", "/reports")
    call("GET", f"/reports/{html_report['id']}/download")

    # data sources
    call("GET", "/data-sources")
    call("GET", "/data-sources/datasets")

    failed = [r for ok, r in results if not ok]
    print("\n".join(r for _, r in results))
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED CHECKS:")
        print("\n".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())