"""The Overview follows the sites the user picked, and never mixes sites between modules."""
import csv
import json
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import data_access
from app.main import app

REPO_DATA = Path(__file__).resolve().parents[1] / "data"
client = TestClient(app)


@pytest.fixture()
def two_regions(tmp_path, monkeypatch):
    shutil.copytree(REPO_DATA, tmp_path, dirs_exist_ok=True)
    # A second groundwater site with only the first 5 wells
    shutil.copytree(tmp_path / "aqua-1", tmp_path / "aqua-2")
    rows = list(csv.DictReader((tmp_path / "aqua-1" / "wells.csv").open()))[:5]
    with (tmp_path / "aqua-2" / "wells.csv").open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    sites = json.loads((tmp_path / "sites.json").read_text())
    second = dict(next(s for s in sites if s["id"] == "aqua-1"), id="aqua-2", name="Second groundwater site")
    (tmp_path / "sites.json").write_text(json.dumps(sites + [second]))
    monkeypatch.setattr(data_access, "DATA_DIR", tmp_path)


def test_the_overview_uses_the_chosen_groundwater_site(two_regions):
    d = client.get("/api/dashboard/overview", params={"aquatrace": "aqua-2"}).json()
    assert d["modules"]["aquatrace"]["site"] == "aqua-2"
    assert d["modules"]["aquatrace"]["total_wells"] == 5


def test_without_a_choice_the_first_site_of_each_module_is_used(two_regions):
    d = client.get("/api/dashboard/overview").json()
    assert d["modules"]["aquatrace"]["site"] == "aqua-1"


def test_a_site_from_another_module_is_refused(two_regions):
    r = client.get("/api/dashboard/overview", params={"aquatrace": "methane-1"})
    assert r.status_code == 400
