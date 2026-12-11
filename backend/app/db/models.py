from geoalchemy2 import Geometry
from sqlalchemy import BigInteger, Column, Date, ForeignKey, Integer, Numeric, SmallInteger, Text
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
