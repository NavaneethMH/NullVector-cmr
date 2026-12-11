"""Dataset model — records dataset metadata and provenance."""

from datetime import datetime
from typing import Any, Optional
from sqlalchemy import DateTime, Integer, Numeric, String, Text, func, Boolean
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Dataset(Base):
    __tablename__ = "datasets"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(255), nullable=False)  # NASA | Copernicus | CGWB | India-WRIS | demo
    license: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    attribution: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    spatial_resolution_meters: Mapped[Optional[float]] = mapped_column(Numeric(8, 2), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    metadata_json: Mapped[Optional[dict]] = mapped_column("metadata", JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Dataset id={self.id} name={self.name} source={self.source}>"