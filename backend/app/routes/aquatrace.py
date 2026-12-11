from fastapi import APIRouter, HTTPException, Query
from app.analysis.idw import compute_idw_grid
from app.analysis.water_limits import BIS_LIMITS, evaluate_well
from app.data_access import load_meta, load_wells

router = APIRouter(prefix="/api/aquatrace", tags=["aquatrace"])

ALLOWED_IDW_PARAMS = {"ph", "tds", "nitrate", "fluoride"}


@router.get("/wells")
def get_wells(site: str = Query(..., description="Site ID, e.g. aqua-1")):
    try:
        meta = load_meta(site)
        raw_wells = load_wells(site)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    units = {k: v["unit"] for k, v in BIS_LIMITS.items() if v["unit"]}
    wells_out = []
    for w in raw_wells:
        flags, worst_status, summary_public = evaluate_well(w["values"])
        wells_out.append({
            "well_id": w["well_id"],
            "lat": w["lat"],
            "lon": w["lon"],
            "sample_date": w["sample_date"],
            "values": w["values"],
            "units": units,
            "flags": flags,
            "worst_status": worst_status,
            "summary_public": summary_public,
        })

    return {
        "site": site,
        "limits_source": "BIS IS 10500:2012",
        "wells": wells_out,
        "evidence": {
            "class": meta.get("evidence_class", "SYNTHETIC"),
            "source": meta.get("source", "Unknown"),
            "date": meta.get("date"),
            "coverage": meta.get("coverage"),
            "limitations": meta.get("limitations", "Nearby well measurements do not certify household water safety."),
        },
    }


@router.get("/idw")
def get_idw(
    site: str = Query(...),
    parameter: str = Query(...),
    power: float = Query(default=2.0, ge=1.0, le=3.0),
    cell_size_m: float = Query(default=500.0, ge=100.0, le=2000.0),
):
    if parameter not in ALLOWED_IDW_PARAMS:
        raise HTTPException(status_code=400, detail=f"Parameter '{parameter}' is not allowed. Choose from {sorted(ALLOWED_IDW_PARAMS)}.")
    try:
        raw_wells = load_wells(site)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    try:
        result = compute_idw_grid(raw_wells, parameter=parameter, power=power, cell_size_m=cell_size_m)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "parameter": parameter,
        "unit": BIS_LIMITS[parameter]["unit"],
        "power": power,
        "wells_used": result["wells_used"],
        "grid": result["grid"],
        "validation": result["validation"],
        "evidence": {
            "class": "MODELLED",
            "source": "IDW from observed/demo wells",
            "limitations": "Unreliable far from wells; cells over 5 km from any well are omitted.",
        },
    }
