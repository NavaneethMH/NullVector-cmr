from datetime import datetime, timezone
from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, Column, Date, DateTime, Float, ForeignKey, Integer, JSON, Numeric, SmallInteger, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


class DataSource(Base):
    __tablename__ = "data_source"
    source_id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(Text, nullable=False)
    url = Column(Text)
    licence = Column(Text)


class Site(Base):
    __tablename__ = "site"
    site_id = Column(Text, primary_key=True)
    module = Column(Text, nullable=False)
    name = Column(Text, nullable=False)
    geom = Column(Geometry("GEOMETRY", srid=4326))


class Well(Base):
    __tablename__ = "well"
    well_id = Column(Text, primary_key=True)
    site_id = Column(Text, ForeignKey("site.site_id"))
    location = Column(Geometry("POINT", srid=4326), nullable=False)
    source_type = Column(Text)


class WaterSample(Base):
    __tablename__ = "water_sample"
    sample_id = Column(BigInteger, primary_key=True, autoincrement=True)
    well_id = Column(Text, ForeignKey("well.well_id"))
    sample_date = Column(Date, nullable=False)
    ph = Column(Numeric)
    tds_mg_l = Column(Numeric)
    nitrate_mg_l = Column(Numeric)
    fluoride_mg_l = Column(Numeric)
    arsenic_mg_l = Column(Numeric)
    lead_mg_l = Column(Numeric)
    evidence_class = Column(Text, nullable=False)
    source_id = Column(Integer, ForeignKey("data_source.source_id"))


class MethaneObservation(Base):
    __tablename__ = "methane_observation"
    obs_id = Column(BigInteger, primary_key=True, autoincrement=True)
    site_id = Column(Text, ForeignKey("site.site_id"))
    obs_date = Column(Date, nullable=False)
    xch4_ppb = Column(Numeric, nullable=False)
    qa_value = Column(Numeric)
    pixel = Column(Geometry("POLYGON", srid=4326))
    evidence_class = Column(Text, nullable=False)
    source_id = Column(Integer, ForeignKey("data_source.source_id"))


class RasterProduct(Base):
    __tablename__ = "raster_product"
    product_id = Column(BigInteger, primary_key=True, autoincrement=True)
    site_id = Column(Text, ForeignKey("site.site_id"))
    product_type = Column(Text, nullable=False)
    acquired_on = Column(Date, nullable=False)
    cloud_pct = Column(Numeric)
    file_uri = Column(Text, nullable=False)
    evidence_class = Column(Text, nullable=False)
    source_id = Column(Integer, ForeignKey("data_source.source_id"))


class InterventionRecord(Base):
    __tablename__ = "intervention"
    intervention_id = Column(Text, primary_key=True)
    site_id = Column(Text, ForeignKey("site.site_id"))
    name = Column(Text, nullable=False)
    cost_inr = Column(Numeric, nullable=False)
    urgency = Column(SmallInteger, nullable=False)
    impact = Column(SmallInteger, nullable=False)
    confidence = Column(SmallInteger, nullable=False)
    feasibility = Column(SmallInteger, nullable=False)
    basis = Column(Text, nullable=False)


class SavedScenario(Base):
    __tablename__ = "saved_scenario"
    id = Column(Text, primary_key=True)
    owner_sub = Column(Text, nullable=False, index=True)
    name = Column(Text, nullable=False)
    budget = Column(BigInteger, nullable=False)
    weights = Column(JSON, nullable=False)
    total_cost = Column(BigInteger, nullable=False)
    utilisation_pct = Column(Float, nullable=False)
    selected_count = Column(Integer, nullable=False)
    total_score = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))


class IngestionJob(Base):
    __tablename__ = "ingestion_job"
    job_id = Column(Text, primary_key=True)
    dedup_key = Column(Text, nullable=False, unique=True, index=True)
    source = Column(Text, nullable=False)
    region = Column(Text, nullable=False)
    dataset = Column(Text, nullable=False)
    acquisition_date = Column(Text, nullable=False)
    status = Column(Text, nullable=False, index=True)
    retries = Column(Integer, nullable=False, default=0)
    max_retries = Column(Integer, nullable=False, default=2)
    error = Column(Text)
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))


class LandcoverLabel(Base):
    """One person's land-cover label for one MineRegen candidate point."""
    __tablename__ = "landcover_label"
    id = Column(Integer, primary_key=True, autoincrement=True)
    point_id = Column(Text, nullable=False, index=True)
    label = Column(Text, nullable=False)
    labeller_sub = Column(Text, nullable=False, index=True)
    labeller_role = Column(Text, nullable=False)
    imagery = Column(Text)
    notes = Column(Text)
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    __table_args__ = (UniqueConstraint("point_id", "labeller_sub", name="uq_label_point_labeller"),)


class TerraScanSubmission(Base):
    """One screened photo: who sent it, where they say and the photo says it was taken, and where it is stored."""
    __tablename__ = "terrascan_submission"
    id = Column(Text, primary_key=True)
    owner_sub = Column(Text, nullable=False, index=True)
    filename = Column(Text, nullable=False)
    image_format = Column(Text, nullable=False)
    size_bytes = Column(Integer, nullable=False)
    lat = Column(Float, nullable=False)
    lon = Column(Float, nullable=False)
    exif_lat = Column(Float)
    exif_lon = Column(Float)
    nearest_site_id = Column(Text)
    distance_km = Column(Float)
    storage_path = Column(Text)  # set only when the photo was really uploaded
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
