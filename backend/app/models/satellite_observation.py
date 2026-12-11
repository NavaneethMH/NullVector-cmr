"""SatelliteObservation model — satellite-derived observations."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, func, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class SatelliteObservation(Base):
    __tablename__ = "satellite_observations"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    site_id: Mapped[int] = mapped_column(
        ForeignKey("monitored_sites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sensor: Mapped[str] = mapped_column(String(100), nullable=False, index=True)  # sentinel-2 | landsat-8 | sentinel-5p | emit
    band: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)  # e.g. B8, B4, CH4
    value: Mapped[Optional[float]] = mapped_column(Numeric(14, 6), nullable=True)
    acquired_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    resolution_meters: Mapped[Optional[float]] = mapped_column(Numeric(8, 2), nullable=True)
    source: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    dataset_id: Mapped[Optional[int]] = mapped_column(ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="satellite_observations")
    dataset = relationship("Dataset")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<SatelliteObservation id={self.id} sensor={self.sensor}>"