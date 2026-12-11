from typing import List, Optional
from fastapi import APIRouter, Query
from app.data_access import load_sites
from app.models import SiteInfo

router = APIRouter(prefix="/api", tags=["sites"])


@router.get("/sites", response_model=List[SiteInfo])
def get_sites(
    module: Optional[str] = Query(
        default=None,
        description="Filter sites by module: aquatrace, methanemap, or mineregen",
    )
):
    return load_sites(module=module)
