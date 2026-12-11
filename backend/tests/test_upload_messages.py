"""A researcher uploads well results the way labs really write them."""
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)
HEADER = "well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead\n"


def _upload(body: str):
    return client.post("/api/aquatrace/upload", files={"file": ("wells.csv", HEADER + body, "text/csv")})


def test_text_in_a_value_column_gets_a_clear_message_not_a_crash():
    r = _upload("L1,12.97,77.59,2026-11-02,7.1,450,BDL,0.8,,\n")
    assert r.status_code == 400
    detail = r.json()["detail"]
    assert "row 2" in detail and "nitrate" in detail and "BDL" in detail


def test_blank_values_still_mean_not_measured():
    r = _upload("L1,12.97,77.59,2026-11-02,7.1,450,30,0.8,,\n")
    assert r.status_code == 200
    assert r.json()["wells"][0]["values"]["arsenic"] is None


def test_a_lab_file_with_only_some_tests_is_accepted():
    body = "well_id,lat,lon,sample_date,nitrate,fluoride\nL1,12.97,77.59,2026-11-02,52,1.7\n"
    r = client.post("/api/aquatrace/upload", files={"file": ("lab.csv", body, "text/csv")})
    assert r.status_code == 200, r.text
    v = r.json()["wells"][0]["values"]
    assert v["nitrate"] == 52 and v["fluoride"] == 1.7 and v["ph"] is None


def test_a_file_with_no_test_results_gets_a_clear_message():
    body = "well_id,lat,lon,sample_date\nL1,12.97,77.59,2026-11-02\n"
    r = client.post("/api/aquatrace/upload", files={"file": ("lab.csv", body, "text/csv")})
    assert r.status_code == 400
    assert "at least one" in r.json()["detail"]
