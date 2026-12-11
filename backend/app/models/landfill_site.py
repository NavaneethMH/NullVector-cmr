"""LandfillSite model — MethaneMap module."""

from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from geoalchemy2 import Geometry

from app.database.base import Base


class LandfillSite(Base):
    __tablename__ = "landfill_sites"
    __table_args__ = (Index("idx_landfill_sites_boundary", "boundary", postgresql_using="gist"),)

    id: Mapped[int] = mapped_column(ForeignKey("monitored_sites.id", ondelete="CASCADE"), primary_key=True)
    boundary: Mapped[Optional[object]] = mapped_column(
        Geometry(geometry_type="POLYGON", srid=4326, spatial_index=False), nullable=True
    )
    operator: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    area_hectares: Mapped[Optional[float]] = mapped_column(Numeric(10, 2), nullable=True)
    years_operational: Mapped[Optional[float]] = mapped_column(Numeric(6, 1), nullable=True)
    waste_volume_tons: Mapped[Optional[float]] = mapped_column(Numeric(14, 1), nullable=True)
    waste_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    cover_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    has_gas_collection: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="landfill")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<LandfillSite id={self.id}>"