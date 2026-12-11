"""MonitoredSite model — shared spatial entity across all modules."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, Index, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from geoalchemy2 import Geography

from app.database.base import Base


class MonitoredSite(Base):
    __tablename__ = "monitored_sites"
    __table_args__ = (Index("idx_monitored_sites_geom", "geom", postgresql_using="gist"),)

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    module: Mapped[str] = mapped_column(String(50), nullable=False, index=True)  # methane | aqua | mine
    # WGS84 point stored as geography for accurate distance calculations.
    geom: Mapped[Optional[object]] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=True
    )
    # Denormalised coordinates for fast API serialisation; kept in sync with geom.
    latitude: Mapped[Optional[float]] = mapped_column(Numeric(9, 6), nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Numeric(9, 6), nullable=True)
    region: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(50), default="active", nullable=False)  # active | inactive | archived
    description: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    # Relationships
    landfill = relationship("LandfillSite", back_populates="site", uselist=False, cascade="all, delete-orphan")
    groundwater = relationship("GroundwaterSite", back_populates="site", uselist=False, cascade="all, delete-orphan")
    mining = relationship("MiningSite", back_populates="site", uselist=False, cascade="all, delete-orphan")
    observations = relationship("EnvironmentalObservation", back_populates="site", cascade="all, delete-orphan")
    satellite_observations = relationship(
        "SatelliteObservation", back_populates="site", cascade="all, delete-orphan"
    )
    predictions = relationship("ModelPrediction", back_populates="site", cascade="all, delete-orphan")
    risk_assessments = relationship("RiskAssessment", back_populates="site", cascade="all, delete-orphan")
    interventions = relationship("Intervention", back_populates="site", cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="site", cascade="all, delete-orphan")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<MonitoredSite id={self.id} name={self.name} module={self.module}>"