"""EnvironmentalObservation model — shared observations across modules."""

from datetime import datetime
from typing import Optional
import json
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, func, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class EnvironmentalObservation(Base):
    __tablename__ = "environmental_observations"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    site_id: Mapped[int] = mapped_column(
        ForeignKey("monitored_sites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parameter: Mapped[str] = mapped_column(String(100), nullable=False, index=True)  # pH | TDS | CH4 | NDVI | ...
    value: Mapped[float] = mapped_column(Numeric(14, 6), nullable=False)
    unit: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    source: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    dataset_id: Mapped[Optional[int]] = mapped_column(ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="observations")
    dataset = relationship("Dataset")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<EnvironmentalObservation id={self.id} parameter={self.parameter} value={self.value}>"