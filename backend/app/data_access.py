import json
import os
from pathlib import Path
from typing import List, Optional
from app.models import SiteInfo

DATA_DIR = Path(os.getenv("DATA_DIR", Path(__file__).resolve().parent.parent / "data"))


def load_sites(module: Optional[str] = None) -> List[SiteInfo]:
    sites_file = DATA_DIR / "sites.json"
    if not sites_file.exists():
        return []
    with open(sites_file, "r", encoding="utf-8") as f:
        raw = json.load(f)
    sites = [SiteInfo(**item) for item in raw]
    if module:
        sites = [s for s in sites if s.module == module]
    return sites
