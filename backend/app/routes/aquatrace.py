import csv
import io
from fastapi import APIRouter, File, HTTPException, Query, UploadFile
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


# Only what identifies a sample is required. A lab may test some parameters and not others,
# and uploads are always labelled OBSERVED, so no evidence or source column is needed.
REQUIRED_CSV_COLS = {"well_id", "lat", "lon", "sample_date"}
PARAMETER_COLS = ("ph", "tds", "nitrate", "fluoride", "arsenic", "lead")
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB (SRS NFR-11)


@router.post("/upload")
async def upload_wells_csv(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 5 MB limit.")

    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded CSV.")

    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or not REQUIRED_CSV_COLS.issubset(set(reader.fieldnames)):
        missing = sorted(REQUIRED_CSV_COLS - set(reader.fieldnames or []))
        raise HTTPException(status_code=400, detail=f"Missing required CSV columns: {', '.join(missing)}")
    if not any(c in reader.fieldnames for c in PARAMETER_COLS):
        raise HTTPException(
            status_code=400,
            detail=f"The file needs at least one test result column: {', '.join(PARAMETER_COLS)}.",
        )

    units = {k: v["unit"] for k, v in BIS_LIMITS.items() if v["unit"]}
    wells_out = []
    for idx, r in enumerate(reader, start=2):
        try:
            lat = float(r["lat"])
            lon = float(r["lon"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail=f"Invalid coordinates on row {idx}.")
        if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
            raise HTTPException(status_code=400, detail=f"Coordinates out of range on row {idx}.")

        def _opt(name: str, row: int = idx, rec: dict = r):
            val = (rec.get(name) or "").strip()
            if val == "":
                return None  # blank means not measured
            try:
                return float(val)
            except ValueError:
                raise HTTPException(
                    status_code=400,
                    detail=f"On row {row}, the {name} value '{val[:20]}' is not a number. "
                    "Leave it blank if it was not measured.",
                )

        values = {name: _opt(name) for name in PARAMETER_COLS}
        flags, worst_status, summary_public = evaluate_well(values)
        wells_out.append({
            "well_id": r["well_id"],
            "lat": lat,
            "lon": lon,
            "sample_date": r["sample_date"],
            "values": values,
            "units": units,
            "flags": flags,
            "worst_status": worst_status,
            "summary_public": summary_public,
        })

    if not wells_out:
        raise HTTPException(status_code=400, detail="CSV contains no well rows.")

    return {
        "site": "uploaded",
        "limits_source": "BIS IS 10500:2012",
        "wells": wells_out,
        "evidence": {
            "class": "OBSERVED",
            "source": f"User-uploaded CSV ({file.filename})",
            "coverage": f"{len(wells_out)} wells",
            "limitations": "User-supplied data; nearby well measurements do not certify household water safety.",
        },
    }
