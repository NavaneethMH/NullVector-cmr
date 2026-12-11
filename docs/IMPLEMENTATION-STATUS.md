# TerraSentinel Implementation Status

- **Current phase**: Stage 4.6 — MineRegen real-world dataset acquisition audit complete; training still BLOCKED on human-verified labels (see `MINEREGEN-DATASET-READINESS.md`)
- **Next permitted phase**: Production Pilot / External Integration (awaiting user approval)
- **Latest pushed branch**: `main`
- **Latest commit hash**: pending Phase 3 extensions commit
- **Deployment status**: Local MVP + Phase 2 & 3 extensions verified

## Completed Tasks (Phase 3 Extensions)
- **Authentication**: Supabase JWT verification (`backend/app/auth/supabase_auth.py`) with `citizen`, `researcher`, `agency`, `admin` roles, decoupled from Public/Technical mode (`frontend/src/context/AuthContext.tsx`)
- **TerraScan**: Photo upload, location confirmation, visual screening & nearest-site report (`backend/app/routes/terrascan.py`, `frontend/src/pages/TerraScan.tsx`)
- **Budget Analysis**: Module-wise expenditure & utilisation % in `backend/app/analysis/optimiser.py`
- **Basic 3D GIS**: MapLibre GL JS 3D boundary view (`frontend/src/pages/Map3D.tsx`), preserving all 2D Leaflet maps

## Test Results
- `backend`: `pytest -q` -> 25 passed
- `frontend`: `npm run build` (`tsc -b && vite build`) -> passed

## Blockers
- Live PostgreSQL/PostGIS, Supabase project credentials, Copernicus/GEE credentials, and external pilot partner outreach are not configured in this environment.
