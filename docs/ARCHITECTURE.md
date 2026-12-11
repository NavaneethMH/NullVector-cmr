# TerraSentinel — Architecture

## Architecture diagram

```mermaid
flowchart TB
    subgraph FE["Frontend · React + TypeScript + Vite"]
        CC[Command Center]
        MM[MethaneMap]
        AT[AquaTrace]
        MR[MineRegen]
        SAI[Sentinel AI]
        OPT[Intervention Optimizer]
        REP[Reports & Analytics]
        DS[Data Sources]
    end

    subgraph BE["Backend · FastAPI"]
        API[REST API /api/v1]
        INTEL[Intelligence Layer<br/>scoring · hotspots · priority]
        AI[Sentinel AI<br/>tool-based agent]
        SOLVER[OR-Tools Optimizer<br/>knapsack]
        METH[ML · MethaneMap<br/>XGBoost]
        AQUA[ML · AquaTrace<br/>RandomForest + kriging/IDW]
        MINE[ML · MineRegen<br/>spectral classifier + priority]
        REPORTS[Report Engine<br/>HTML · CSV · PDF]
    end

    subgraph DB["PostgreSQL 18 + PostGIS 3.6"]
        SITES[(monitored_sites<br/>geography)]
        OBS[(observations<br/>satellite)]
        RISK[(risk_assessments<br/>model_predictions)]
        INT[(interventions<br/>optimisation_runs)]
        META[(datasets · reports<br/>audit_logs)]
    end

    subgraph EXT["Open Data (integration-ready)"]
        NASA[NASA Earthdata / EMIT]
        COPER[Copernicus Sentinel-2/5P]
        LANDSAT[USGS Landsat]
        CGWB[CGWB · India-WRIS]
    end

    FE -->|axios /api| API
    API --> INTEL & AI & SOLVER & METH & AQUA & MINE & REPORTS
    METH & AQUA & MINE --> RISK
    INTEL --> RISK & SITES
    AI --> INTEL & SOLVER & RISK
    SOLVER --> INT
    REPORTS --> META
    API --> SITES & OBS & RISK & INT & META
    NASA & COPER & LANDSAT & CGWB -.->|STAC / ingestion interface| API
```

## 1. Repository Audit (Phase 1)
- Workspace `C:\ts1` is empty (greenfield).
- Runtime available: Node 26.14.0, npm 12.2.3, Python 3.12.10, pip 26.2.1.
- PostgreSQL 18 installed at `C:\Program Files\PostgreSQL\18`; server started on port 5432 with trust auth (local).
- Database `terrasentinel` created; PostGIS 3.6 extension enabled.
- Git not initialized yet.

## 2. Recommended Architecture (Phase 2)
### Backend (FastAPI, modular)
```
backend/app/main.py              -> app factory, routers, middleware, health
backend/app/core/config.py       -> pydantic settings from .env
backend/app/database/session.py  -> SQLAlchemy async/sync engine + session
backend/app/database/base.py     -> declarative base
backend/app/models/              -> SQLAlchemy ORM models (one file per entity)
backend/app/schemas/             -> Pydantic v2 request/response schemas
backend/app/api/                 -> FastAPI routers (v1)
backend/app/api/deps.py          -> get_db dependency
backend/app/services/            -> business logic per domain
backend/app/modules/             -> methane, aqua, mine, intelligence, optimizer
backend/app/modules/*/ml.py      -> model training/prediction
```

### Frontend (React + Vite + TS + Tailwind + shadcn/ui)
```
frontend/src/features/<module>/  -> feature-scoped pages & components
frontend/src/components/         -> shared UI (maps, charts, Sentinel AI chat)
frontend/src/hooks/              -> data-fetching hooks
frontend/src/services/           -> API client (axios/fetch)
frontend/src/layouts/            -> shell, sidebar, topbar
```

### Data / ML / Geospatial
- `ml/` — training scripts, preprocessing, saved models per module
- `geospatial/` — ingestion, processing, satellite, analysis
- `data/demo/` — clearly labelled synthetic demo datasets (works offline)

### Integration
- Common `monitored_sites` table + PostGIS `geography`/`geometry` column shared by all three modules.
- `model_predictions` and `risk_assessments` tables record model version, timestamp, inputs, outputs, confidence.
- `interventions`, `intervention_costs`, `optimisation_runs` feed the OR-Tools optimizer.
- Sentinel AI = structured-query + rule-based fallback over these tables (no external LLM required; LLM optional via env var).

## 3. Database Design
Entities (PostgreSQL + PostGIS):
- `users` (id, email, role, created_at)
- `monitored_sites` (id, name, module, geom GEOGRAPHY(Point,4326), region, status, created_at)
- `landfill_sites` (site_id FK, boundary GEOMETRY(Polygon,4326), ...)
- `groundwater_sites` (site_id FK, ...)
- `mining_sites` (site_id FK, ...)
- `environmental_observations` (id, site_id, parameter, value, unit, observed_at, source)
- `satellite_observations` (id, site_id, sensor, band, value, acquired_at, resolution_m, source)
- `model_predictions` (id, site_id, module, model_name, model_version, prediction, confidence, inputs_json, created_at)
- `risk_assessments` (id, site_id, module, risk_level, score, factors_json, assessed_at)
- `interventions` (id, site_id, type, cost, benefit_score, feasibility, urgency, status)
- `intervention_costs` (id, intervention_type, unit_cost, currency, source)
- `optimisation_runs` (id, budget, total_cost, remaining, benefit_score, status, created_at, result_json)
- `datasets` (id, name, source, license, attribution, spatial_resolution_m, created_at)
- `reports` (id, site_id, title, type, format, path, generated_at)
- `audit_logs` (id, actor, action, entity, entity_id, details_json, created_at)

Indexes: spatial index on `monitored_sites.geom`; B-tree on `site_id`, `observed_at`, `module`.

## 4. Dependency Installation Plan (pragmatic, offline-capable)
Backend (requirements.txt): fastapi, uvicorn, sqlalchemy[asyncio], psycopg2-binary, pydantic, pydantic-settings, alembic, python-dotenv, geoalchemy2, shapely, pandas, numpy, scipy, scikit-learn, xgboost, networkx, ortools, mlflow, python-multipart, python-jose[cryptography], passlib[bcrypt].
Frontend (package.json): react, react-dom, typescript, vite, tailwindcss, postcss, autoprefixer, lucide-react, recharts, react-leaflet, leaflet, shadcn/ui components (built manually to avoid CLI), axios, clsx, tailwind-merge, framer-motion, zod, react-hook-form.
Optional heavy geospatial (kept OUT of core install, installed only if available): geopandas, rasterio, gdal, torch, torchgeo, pykrige, pysal, eo-learn, eodag. These are isolated behind feature flags so the app runs without them.

## 5. Development Phases
1. Phase 1 — Repository audit (done): empty workspace, DB ready.
2. Phase 2 — Architecture + schema + alembic + core app (in progress).
3. Phase 3 — Core foundation: React + Vite + Tailwind + shadcn design system, FastAPI app, DB connection, shared navigation.
4. Phase 4 — Modules: MethaneMap, AquaTrace, MineRegen (CRUD + map + risk).
5. Phase 5 — AI/Geospatial: preprocessing, training, prediction, spatial analysis.
6. Phase 6 — Sentinel AI + OR-Tools optimizer + what-if simulator.
7. Phase 7 — Visual polish: animations, responsiveness, demo mode, reports.
8. Phase 8 — Testing: backend APIs, ML, geospatial, optimizer, E2E.
9. Phase 9 — Deployment prep: local demo, Render/Vercel instructions.

## 6. Technical Risks
- Heavy geospatial deps (GDAL/geopandas/rasterio/torch) hard to install on Windows. Mitigation: optional, isolated behind feature flags; core app runs without them; pure-Python/PostGIS fallback.
- No external LLM guaranteed offline. Mitigation: rule-based structured-query Sentinel AI fallback that never invents measurements.
- Postgres/PostGIS must be running for backend tests. Mitigation: clear Windows startup commands in README.
- OR-Tools on Windows Python 3.12 — verify wheel availability; fallback to greedy knapsack if unavailable.

## 7. Hackathon-Critical Feature Priorities (P0)
1. Working local demo with labelled synthetic data (offline).
2. Shared interactive map with site markers + filters.
3. MethaneMap risk estimation (XGBoost/sklearn).
4. AquaTrace contamination risk + PyKrige interpolation (optional).
5. MineRegen NDVI/change detection.
6. Sentinel AI assistant (rule-based, explains scores).
7. OR-Tools Intervention Optimizer with budget slider.
8. Report generation (PDF/CSV).
9. What-if simulator.
10. Visual polish (dark theme, emerald/cyan accents, glass panels).