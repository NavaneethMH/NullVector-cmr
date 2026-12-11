from app.ingestion.scheduler import get_ingestion_interval_seconds, validate_external_integrations


def test_scheduler_interval_and_credentials(monkeypatch):
    monkeypatch.setenv("INGESTION_INTERVAL_SECONDS", "120")
    assert get_ingestion_interval_seconds() == 120

    monkeypatch.setenv("INGESTION_INTERVAL_SECONDS", "10")
    assert get_ingestion_interval_seconds() == 60  # minimum 60s

    creds = validate_external_integrations()
    assert "copernicus_configured" in creds
    assert "gee_configured" in creds
