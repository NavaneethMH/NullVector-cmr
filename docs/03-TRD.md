# 03 — Technical Requirements Document (TRD)

> **What this document answers:** *which technologies* we use, *why*, and what technical conditions must hold. Functional behaviour is in the SRS (02); the structure is in the Architecture (06).

## 1. Technology choices

### 1.1 MVP stack (what we actually install)

| Layer | Choice | Why this one | Rejected alternative |
|---|---|---|---|
| Frontend framework | React + TypeScript, built with **Vite** | Team familiarity, fast dev server | Next.js (server features not needed) |
| Styling | Tailwind CSS | Fast to write; no design system to learn | shadcn/ui (optional, add only if time allows) |
| Map | Leaflet + React-Leaflet | Free, no API key, supports GeoJSON and image overlays | Mapbox (needs a key), Google Maps (billing) |
| Charts | Recharts | Simple React API | Chart.js (fine too) |
| Backend | Python 3.11 + FastAPI + Uvicorn | Same language as the analysis; automatic API docs at `/docs` | Flask (no built-in validation) |
| Validation | Pydantic v2 | Comes with FastAPI | — |
| Data handling | Pandas, NumPy | Standard | — |
| Geospatial (offline scripts) | Rasterio, GeoPandas, Shapely | Read GeoTIFFs and polygons | GDAL CLI directly (harder for beginners) |
| ML | scikit-learn (Isolation Forest) | One import, well documented | XGBoost (not needed in the MVP) |
| Optimisation | Plain Python brute force; Google OR-Tools optional | ≤15 items is trivial; brute force is easy to explain | — |
| Storage | CSV / GeoJSON / PNG / JSON files in `backend/data/` | Zero setup; 3 sites only | PostgreSQL + PostGIS (future, see 07) |
| Testing | pytest + FastAPI TestClient | Standard | — |
| Version control | Git + GitHub | — | — |
| Hosting | Vercel (frontend), Render (backend) | Free tiers; Git-based deploys | Must verify current free-tier limits |

### 1.2 Future stack (NOT in the MVP)

| Need | Tool |
|---|---|
| Many sites, spatial queries | PostgreSQL + PostGIS, SQLAlchemy + GeoAlchemy2 |
| Kriging with uncertainty | PyKrige |
| Automated satellite search | STAC API / EODAG, or Google Earth Engine |
| Land-cover classification | scikit-learn Random Forest; later PyTorch/TorchGeo |
| Background jobs | A task queue (e.g. Celery or RQ) |
| Authentication (Proposed Ph 3–4) | FastAPI OAuth2 / JWT (kept separate from Public/Technical display mode) |
| 3D GIS (Proposed Ph 3–4) | MapLibre GL JS / Deck.gl |
| Motion & WebGL (Proposed Ph 4) | Framer Motion, Three.js (selective) |
| Live updates (Proposed Ph 4) | FastAPI WebSockets + scheduled jobs |

## 2. Technical requirements

| ID | Requirement |
|---|---|
| TR-01 | Python ≥ 3.11 and Node.js ≥ 18 LTS on every developer machine |
| TR-02 | All Python dependencies pinned in `backend/requirements.txt` |
| TR-03 | All JS dependencies locked by `frontend/package-lock.json` |
| TR-04 | Heavy geospatial libraries (Rasterio, GeoPandas) are needed only by **offline scripts** in `backend/scripts/`, not by the deployed API. They go in a separate `requirements-scripts.txt`. |
| TR-05 | The deployed API depends only on FastAPI, Pydantic, Pandas, NumPy and scikit-learn. |
| TR-06 | The backend reads its allowed frontend origin from an environment variable (CORS). |
| TR-07 | The frontend reads the backend URL from `VITE_API_BASE_URL`. |
| TR-08 | Raster outputs for the map are pre-rendered PNGs plus bounds (Leaflet `ImageOverlay`), not served as GeoTIFFs. |
| TR-09 | No secrets (Copernicus/Earth Engine credentials) are committed. Use `.env` files listed in `.gitignore`. |
| TR-10 | All coordinates use WGS84 (EPSG:4326) when sent to the frontend. Area calculations use a projected CRS (e.g. the matching UTM zone). |

**Why TR-04 matters:** Rasterio and GeoPandas pull in GDAL, which is large and often fails to install on free hosting. Keeping it out of the deployed API removes the most likely deployment failure.

**Why TR-10 matters:** measuring area in degrees gives wrong hectares. Always reproject before computing area.

## 3. Data processing approach

```
Raw data (downloaded once)  →  offline Python scripts  →  small output files  →  FastAPI serves them
```

| Module | Script | Output |
|---|---|---|
| AquaTrace | `scripts/prepare_wells.py` | `wells.csv` (cleaned), IDW computed at request time (fast) |
| MethaneMap | `scripts/prepare_methane.py` | `methane_series.csv` |
| MineRegen | `scripts/prepare_ndvi.py` | `ndvi_before.png`, `ndvi_after.png`, `change.png`, `meta.json` |
| Optimisation | none | `interventions.csv` written by hand |

## 4. Development environment

| Tool | Purpose |
|---|---|
| VS Code | Editor |
| Python venv | Isolate backend packages |
| QGIS (optional) | Visually check rasters and boundaries |
| Postman or the FastAPI `/docs` page | Try API calls |

## 5. Technical constraints and risks

| Constraint/Risk | Effect | Handling |
|---|---|---|
| Free backend hosting may sleep when idle | First request can take a long time | Open the site a few minutes before the demo |
| GDAL install problems on Windows | Script developer blocked | Use conda, or run scripts in Google Colab |
| Large satellite files | Slow downloads and processing | Clip to the site bounding box as early as possible |
| TROPOMI resolution | Cannot isolate one landfill | Stated in the UI (FR-MM-05) |
