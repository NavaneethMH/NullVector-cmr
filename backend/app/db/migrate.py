import logging
import os
from pathlib import Path
from app.db.session import get_engine

log = logging.getLogger(__name__)
MIGRATIONS = Path(__file__).resolve().parent / "migrations"
# Any fixed number works: it stops two server instances creating tables at the same moment
_LOCK_ID = 727001


def run_migrations_if_enabled() -> None:
    """Create the tables on startup when RUN_MIGRATIONS_ON_START is set.

    The SQL files only use CREATE ... IF NOT EXISTS, so running them again is harmless.
    This lets a hosted copy set up its own database without anyone handling the password.
    """
    if os.getenv("RUN_MIGRATIONS_ON_START", "").strip().lower() not in ("1", "true", "yes"):
        return
    url = os.getenv("DATABASE_URL", "").strip()
    if not url.startswith(("postgresql://", "postgresql+psycopg2://", "postgres://")):
        return
    engine = get_engine()
    # One transaction per file: if one file fails (say PostGIS is missing), the others still run
    for sql_file in sorted(MIGRATIONS.glob("*.sql")):
        try:
            with engine.begin() as conn:
                conn.exec_driver_sql(f"SELECT pg_advisory_xact_lock({_LOCK_ID})")
                conn.exec_driver_sql(sql_file.read_text())
            log.info("Database setup ran %s", sql_file.name)
        except Exception as exc:  # A failed setup should not stop the read-only pages from working
            # Log only the database's own message, not the whole SQL file
            reason = str(getattr(exc, "orig", exc)).strip().splitlines()[0]
            log.error("Database setup failed in %s: %s", sql_file.name, reason)
