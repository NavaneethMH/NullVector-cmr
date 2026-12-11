from typing import Literal, Optional
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str
    version: str


class SiteInfo(BaseModel):
    id: str
    module: Literal["aquatrace", "methanemap", "mineregen"]
    name: str
    lat: float
    lon: float
    synthetic: bool
    region: Optional[str] = None
