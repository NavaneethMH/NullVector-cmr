from fastapi.testclient import TestClient
from app.analysis.idw import compute_idw_grid
from app.analysis.methane_anomaly import detect_methane_anomalies
from app.data_access import load_methane_series, load_wells
from app.main import app

client = TestClient(app)


def test_idw_loo_validation_on_aqua1():
    wells = load_wells("aqua-1")
    res = compute_idw_grid(wells, parameter="nitrate", power=2.0)
    assert res["validation"]["method"] == "leave-one-out"
    assert res["validation"]["mae"] >= 0.0
    assert res["wells_used"] == 22


def test_methane_validation_on_methane1():
    rows = load_methane_series("methane-1")
    res = detect_methane_anomalies(rows)
    assert res["valid_days"] == 35
    assert res["sufficient_data"] is True
    assert res["anomaly_count"] >= 0


def test_csv_upload_valid():
    csv_bytes = (
        "well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead,evidence_class,source\n"
        "U001,12.98,77.59,2024-03-01,7.2,450,50,0.8,,,OBSERVED,LabTest\n"
    ).encode("utf-8")
    res = client.post("/api/aquatrace/upload", files={"file": ("wells.csv", csv_bytes, "text/csv")})
    assert res.status_code == 200
    body = res.json()
    assert len(body["wells"]) == 1
    assert body["wells"][0]["worst_status"] == "ABOVE_PERMISSIBLE"


def test_csv_upload_missing_columns():
    csv_bytes = b"well_id,lat,lon\nU001,12.98,77.59\n"
    res = client.post("/api/aquatrace/upload", files={"file": ("bad.csv", csv_bytes, "text/csv")})
    assert res.status_code == 400
    assert "Missing required CSV columns" in res.json()["detail"]


def test_csv_upload_invalid_coordinates():
    csv_bytes = (
        "well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead,evidence_class,source\n"
        "U001,999.0,77.59,2024-03-01,7.2,450,50,0.8,,,OBSERVED,LabTest\n"
    ).encode("utf-8")
    res = client.post("/api/aquatrace/upload", files={"file": ("bad_coords.csv", csv_bytes, "text/csv")})
    assert res.status_code == 400


def test_csv_upload_too_large():
    big = b"a" * (5 * 1024 * 1024 + 1)
    res = client.post("/api/aquatrace/upload", files={"file": ("big.csv", big, "text/csv")})
    assert res.status_code == 413
