import os
from typing import Dict


def get_ingestion_interval_seconds() -> int:
    raw = os.getenv("INGESTION_INTERVAL_SECONDS", "3600").strip()
    try:
        val = int(raw)
        return max(60, val)
    except ValueError:
        return 3600


def validate_external_integrations() -> Dict[str, bool]:
    return {
        "supabase_configured": bool(os.getenv("SUPABASE_JWT_SECRET", "").strip()),
        "copernicus_configured": bool(os.getenv("COPERNICUS_CLIENT_ID", "").strip() and os.getenv("COPERNICUS_CLIENT_SECRET", "").strip()),
        "gee_configured": bool(os.getenv("GEE_SERVICE_ACCOUNT_JSON", "").strip()),
        "database_configured": bool(os.getenv("DATABASE_URL", "").strip()),
    }
