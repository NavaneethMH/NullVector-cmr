"""Schemas for module intelligence results."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class RiskFactor(BaseModel):
    factor: str
    weight: float
    value: Optional[float] = None
    contribution: float = 0.0
    explanation: str = ""


class ModuleAssessment(BaseModel):
    model_config = {"protected_namespaces": ()}

    site_id: int
    site_name: str
    module: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    risk_level: str
    score: float = Field(..., ge=0, le=100)
    confidence: float = Field(..., ge=0, le=1)
    factors: List[RiskFactor] = []
    evidence_date: Optional[datetime] = None
    model_name: Optional[str] = None
    model_version: Optional[str] = None
    recommendations: List[str] = []


class MethaneFeatures(BaseModel):
    """Inputs for methane hotspot risk estimation (all optional with defaults)."""
    site_id: int
    methane_ppb: float = 0.0
    wind_speed: float = 2.0
    temperature_c: float = 30.0
    dump_area_ha: float = 10.0
    has_gas_collection: bool = False
    cover_quality: float = 0.5  # 0 poor .. 1 good
    years_operational: float = 10.0
    waste_volume_tons: float = 100000.0


class AquaFeatures(BaseModel):
    site_id: int
    ph: float = 7.0
    tds: float = 500.0
    conductivity: float = 700.0
    nitrate: float = 10.0
    fluoride: float = 0.5
    arsenic: float = 0.005
    iron: float = 0.2
    chloride: float = 50.0


class MineFeatures(BaseModel):
    site_id: int
    ndvi_current: float = 0.3
    ndvi_prior: float = 0.4
    bare_soil_fraction: float = 0.5
    water_fraction: float = 0.05
    mining_disturbance_fraction: float = 0.3
    slope_deg: float = 10.0
    rainfall_mm: float = 800.0
    years_since_closure: float = 3.0


class Hotspot(BaseModel):
    site_id: int
    site_name: str
    module: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    risk_level: str
    score: float
    reason: str