"""GroundwaterSite model — AquaTrace module."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, Integer, String, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class GroundwaterSite(Base):
    __tablename__ = "groundwater_sites"

    id: Mapped[int] = mapped_column(ForeignKey("monitored_sites.id", ondelete="CASCADE"), primary_key=True)
    well_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    aquifer_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    depth_meters: Mapped[Optional[float]] = mapped_column(Numeric(8, 2), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="groundwater")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<GroundwaterSite id={self.id}>"