"""Monitored site endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.monitored_site import MonitoredSite
from app.schemas.site import SiteCreate, SiteRead, SiteUpdate
from app.services import site_service

router = APIRouter()


def serialize_site(site: MonitoredSite) -> SiteRead:
    return SiteRead(
        id=site.id,
        name=site.name,
        module=site.module,
        region=site.region,
        status=site.status,
        description=site.description,
        latitude=float(site.latitude) if site.latitude is not None else None,
        longitude=float(site.longitude) if site.longitude is not None else None,
        created_at=site.created_at,
        updated_at=site.updated_at,
    )


@router.get("", response_model=List[SiteRead])
def list_sites(
    module: Optional[str] = Query(None, pattern="^(methane|aqua|mine)$"),
    region: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
) -> List[SiteRead]:
    items, _total = site_service.list_sites(db, module, region, status, search, limit, offset)
    return [serialize_site(s) for s in items]


@router.get("/regions", response_model=List[str])
def list_regions(db: Session = Depends(get_db)) -> List[str]:
    return site_service.regions(db)


@router.post("", response_model=SiteRead, status_code=201)
def create_site(payload: SiteCreate, db: Session = Depends(get_db)) -> SiteRead:
    site = site_service.create_site(db, payload)
    return serialize_site(site)


@router.get("/{site_id}", response_model=SiteRead)
def get_site(site_id: int, db: Session = Depends(get_db)) -> SiteRead:
    site = site_service.get_site(db, site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    return serialize_site(site)


@router.patch("/{site_id}", response_model=SiteRead)
def update_site(site_id: int, payload: SiteUpdate, db: Session = Depends(get_db)) -> SiteRead:
    site = site_service.get_site(db, site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    return serialize_site(site_service.update_site(db, site, payload))


@router.delete("/{site_id}", status_code=204)
def delete_site(site_id: int, db: Session = Depends(get_db)) -> None:
    site = site_service.get_site(db, site_id)
    if not site:
        raise HTTPException(status_code=404, detail="Site not found")
    site_service.delete_site(db, site)