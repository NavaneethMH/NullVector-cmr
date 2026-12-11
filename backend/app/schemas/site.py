"""Schemas for monitored sites and observations."""

from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field


class SiteBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    module: str = Field(..., pattern="^(methane|aqua|mine)$")
    region: Optional[str] = None
    status: str = "active"
    description: Optional[str] = None
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)


class SiteCreate(SiteBase):
    pass


class SiteUpdate(BaseModel):
    name: Optional[str] = None
    region: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)


class SiteRead(SiteBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class ObservationCreate(BaseModel):
    site_id: int
    parameter: str
    value: float
    unit: Optional[str] = None
    observed_at: datetime
    source: Optional[str] = None
    is_simulated: bool = False
    notes: Optional[str] = None


class ObservationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    site_id: int
    parameter: str
    value: float
    unit: Optional[str] = None
    observed_at: datetime
    source: Optional[str] = None
    is_simulated: bool = False
    notes: Optional[str] = None