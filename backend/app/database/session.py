"""SQLAlchemy database session and engine configuration."""

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.database.base import Base

# Create engine. psycopg2 is the synchronous driver; pool_pre_ping handles
# reconnects after idle periods (useful for local hackathon demos).
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    echo=False,  # set True to debug SQL; kept quiet for demo readability
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Session:
    """Yield a database session and ensure it is closed after use."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()