from pathlib import Path
import pytest
from app.db.models import Base, Site, Well
from app.ingestion.stac_ingest import build_stac_query, check_ingestion_credentials


def test_postgis_models_and_migration_exist():
    tables = set(Base.metadata.tables.keys())
    assert {"data_source", "site", "well", "water_sample", "methane_observation", "raster_product", "intervention"}.issubset(tables)
    ddl_path = Path(__file__).resolve().parent.parent / "app" / "db" / "migrations" / "001_initial_postgis.sql"
    assert ddl_path.exists()
    assert "CREATE EXTENSION IF NOT EXISTS postgis" in ddl_path.read_text(encoding="utf-8")
    assert Site.__tablename__ == "site"
    assert Well.__tablename__ == "well"


def test_stac_query_builder():
    q = build_stac_query([77.5, 12.9, 77.7, 13.1], "2024-01-01/2024-03-01")
    assert q["collections"] == ["sentinel-2-l2a"]
    assert len(q["bbox"]) == 4

    with pytest.raises(ValueError):
        build_stac_query([77.5, 12.9], "2024-01-01/2024-03-01")


def test_ingestion_credentials_check():
    creds = check_ingestion_credentials()
    assert "copernicus_configured" in creds
    assert "database_configured" in creds
