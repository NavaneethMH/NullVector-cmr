# TerraSentinel — Stage 4 Execution Plan

## 1. Executive Summary
TerraSentinel has completed Phases 0–3 and Infrastructure Stages 1–3.6, including a working React + FastAPI MVP, fail-closed production JWT authentication (`supabase_auth.py`), Docker PostgreSQL 17.5 + PostGIS 3.5 provisioning (`docker-compose.yml`), persistent `SavedScenario` and `IngestionJob` tables, and a cinematic environmental landing page (`Welcome.tsx`). This document defines the dependency-aware Stage 4 execution plan, separating original Phase 4 roadmap objectives from proposed extensions.

## 2. Current Project Baseline
- **Branch / Commit**: `main` at `3b2dc37`
- **Backend**: FastAPI (`39 passed` in `pytest -q`), SQLAlchemy 2.0.36 + GeoAlchemy2 0.15.2 + `psycopg2-binary 2.9.10`, PyJWT fail-closed auth.
- **Database**: Docker `terrasentinel-db` (`postgis/postgis:17-3.5`, port `5434`, volume `terrasentinel_pgdata`, migrations `001_initial_postgis.sql` and `002_scenarios_and_jobs.sql` applied).
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + Leaflet + Recharts + MapLibre GL JS + Framer Motion + `@supabase/supabase-js` (`npm run build` passing).

## 3. Original Phase 4 Objectives (`docs/13-Project-Roadmap.md`)
1. **Multi-Region Expansion & Scheduled Processing Jobs** — Expand beyond 3 demo sites with scheduled data-processing jobs.
2. **Land-Cover Classification (Random Forest, later CNN)** — Only where justified by labelled training data (50–100 points/class).
3. **Higher-Resolution Methane Data Sources** — Evaluate if accessible.
4. **Agency User Accounts & Saved Scenarios** — Multi-user accounts and persistent scenario comparison.
5. **Business Model & Operational Reliability** — Revisit `04-Business-Model-Canvas.md` with pilot evidence.

## 4. Original Exit Criteria
- Multi-region datasets validated and served without regressions.
- Scheduled processing jobs reliable and deduplicated.
- Agency accounts and saved scenarios persisted and isolated per user.

## 5. Existing Implementation Assessment
- **Already Implemented**:
  - `SavedScenario` & `IngestionJob` PostgreSQL persistence (`models.py`, `optimisation.py`, `pipeline.py`).
  - Fail-closed Supabase JWT verification (`supabase_auth.py`) and frontend `AuthContext` + `ProtectedRoute` + `Login`/`Register`.
  - `RegionContext` + `Map3D.tsx` (MapLibre GL JS + AWS Terrain DEM).
  - `TerraScan.tsx` + `/api/terrascan/screen` (initial visual screening).
  - `LiveStatusBadge.tsx` + `/ws/live/status` + `/api/live/jobs`.
  - `MotionConfig reducedMotion="user"` + Framer Motion page transitions.
- **Partially Implemented / Pending External Credentials**:
  - Live Supabase (`SUPABASE_JWT_SECRET`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
  - Live Copernicus Data Space / Google Earth Engine ingestion (`COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET`).
  - TerraScan EXIF GPS parsing & object storage for uploaded photos.
  - Multi-region wiring in `AquaTrace.tsx`, `MethaneMap.tsx`, and `MineRegen.tsx` (currently hardcoded to `aqua-1`, `methane-1`, `mine-1`).

## 6. Proposed Extension Assessment & Scope Classification

| Extension | Classification | Current Status |
|---|---|---|
| Role-based Auth (`citizen`, `researcher`, `agency`, `admin`) | Already implemented (unit-tested) | Live Supabase credentials PENDING |
| Saved Scenarios (PostgreSQL) | Already implemented & PG-verified | Complete |
| TerraScan (Photo + EXIF + Screening) | Partially implemented | EXIF GPS parsing & object storage PENDING |
| 3D GIS (MapLibre GL JS + AWS DEM) | Already implemented (`Map3D.tsx`) | Multi-region wiring in 2D modules PENDING |
| Budget Analysis (`module_breakdown`, `utilisation_pct`) | Already implemented | Cost-impact comparison charts optional |
| Motion UI (Framer Motion + `reducedMotion`) | Already implemented | Complete |
| Live Intelligence (Jobs + WebSocket) | Already implemented & PG-verified | Scheduled cron/worker & live creds PENDING |
| Random Forest Land-Cover Classification | Originally planned for Phase 4 | Blocked on labelled training data |

## 7. Dependency Analysis
- **External Credential Dependencies**: Supabase project keys, Copernicus Data Space / GEE credentials.
- **Data Availability Dependencies**: Labelled land-cover training points for Random Forest; real CGWB/KSPCB field data.
- **Technical Dependencies**: Object storage (e.g., Supabase Storage / S3) before persisting TerraScan images.

## 8. Technical Architecture Considerations
- Preserve the existing modular FastAPI + React architecture; do not introduce Kafka, Celery, or Kubernetes unless job volume requires it.
- Keep `Public` / `Technical` display mode strictly decoupled from `AuthContext` roles.

## 9. Recommended Implementation Sequence (Work Packages)
- **WP-4A — Multi-Region 2D/3D Wiring**: Wire `RegionContext` into `AquaTrace.tsx`, `MethaneMap.tsx`, and `MineRegen.tsx` so switching regions updates all modules consistently.
- **WP-4B — Live External Credentials & Scheduled Ingestion**: Configure live Supabase + Copernicus/GEE credentials and add a lightweight APScheduler/cron trigger for `/api/live/trigger`.
- **WP-4C — TerraScan EXIF & Object Storage**: Add Pillow EXIF GPS extraction and Supabase Storage/S3 persistence for uploaded field photos.
- **WP-4D — Random Forest Land-Cover Classification (Conditional)**: Implement only after 50–100 labelled training points per class are available.

## 10. Technology Stack Review
- Existing stack (React, TypeScript, Vite, Tailwind, Leaflet, MapLibre GL JS, Framer Motion, FastAPI, SQLAlchemy, GeoAlchemy2, scikit-learn) covers all Stage 4 needs.
- **Only justified addition**: `pillow` (already in `requirements-scripts.txt`) for EXIF GPS extraction in WP-4C.

## 11. Acceptance Criteria & Testing Strategy
- **WP-4A**: Switching region updates `AquaTrace`, `MethaneMap`, `MineRegen`, and `Map3D` without console errors; missing-data states render cleanly.
- **WP-4B**: Live Supabase login returns valid JWT accepted by `verify_supabase_token`; scheduled job creates `IngestionJob` in PostgreSQL without duplicates.
- **WP-4C**: Photo upload extracts EXIF GPS (when present), requires user confirmation, and stores image URI.
- **WP-4D**: Random Forest reports confusion matrix and held-out accuracy.

## 12. Risks & Mitigations
- **Missing external credentials**: Keep `local_demo` strictly for `ENV=development` and fail closed in `ENV=production`.
- **Large frontend bundle**: `Map3D` is already code-split; lazy-load additional heavy routes if needed.

## 13. External Dependencies
1. Supabase project (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`).
2. Copernicus Data Space / Google Earth Engine credentials.
3. Pilot partner field/lab data and cost schedules.

## 14. Final Stage 4 Exit Criteria
- All 39+ backend tests and frontend production build pass.
- Live Supabase auth and live PostgreSQL/PostGIS persistence verified end-to-end.
- Multi-region switching verified across all modules.

## 15. Items Requiring User Approval
1. Approval to proceed with **WP-4A (Multi-Region 2D/3D Wiring)** as the first Stage 4 work package.
2. Provisioning/sharing of live Supabase and Copernicus/GEE credentials when ready for WP-4B.
