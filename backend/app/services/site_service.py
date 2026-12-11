"""Monitored site CRUD service."""

from typing import List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.monitored_site import MonitoredSite
from app.schemas.site import SiteCreate, SiteUpdate


def _sync_geom(site: MonitoredSite) -> None:
    """Keep the PostGIS geography column in sync with lat/lon."""
    if site.latitude is not None and site.longitude is not None:
        site.geom = func.ST_GeogFromText(f"SRID=4326;POINT({float(site.longitude)} {float(site.latitude)})")


def list_sites(
    db: Session,
    module: Optional[str] = None,
    region: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
) -> tuple[List[MonitoredSite], int]:
    q = db.query(MonitoredSite)
    if module:
        q = q.filter(MonitoredSite.module == module)
    if region:
        q = q.filter(MonitoredSite.region == region)
    if status:
        q = q.filter(MonitoredSite.status == status)
    if search:
        q = q.filter(MonitoredSite.name.ilike(f"%{search}%"))
    total = q.count()
    items = q.order_by(MonitoredSite.id).offset(offset).limit(limit).all()
    return items, total


def get_site(db: Session, site_id: int) -> Optional[MonitoredSite]:
    return db.get(MonitoredSite, site_id)


def create_site(db: Session, payload: SiteCreate) -> MonitoredSite:
    site = MonitoredSite(
        name=payload.name,
        module=payload.module,
        region=payload.region,
        status=payload.status,
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    _sync_geom(site)
    db.add(site)
    db.flush()  # populate the PostGIS geometry now that an id exists
    db.commit()
    db.refresh(site)
    return site


def update_site(db: Session, site: MonitoredSite, payload: SiteUpdate) -> MonitoredSite:
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(site, key, value)
    if "latitude" in data or "longitude" in data:
        _sync_geom(site)
    db.commit()
    db.refresh(site)
    return site


def delete_site(db: Session, site: MonitoredSite) -> None:
    db.delete(site)
    db.commit()


def regions(db: Session) -> List[str]:
    rows = db.query(MonitoredSite.region).distinct().filter(MonitoredSite.region.isnot(None)).all()
    return sorted(r[0] for r in rows)