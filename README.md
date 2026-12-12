# TerraSentinel

**Detect. Predict. Protect. Restore.**

AI-powered environmental intelligence, prediction and restoration platform unifying three
environmental modules on one geospatial intelligence core:

| Module | Domain |
| --- | --- |
| **MethaneMap** | Landfill methane hotspot detection & emission-risk intelligence |
| **AquaTrace** | Groundwater contamination risk & water security intelligence |
| **MineRegen** | Mine land degradation & ecological restoration intelligence |

Plus a cross-module **Sentinel AI** assistant, an **Intervention Optimizer** (Google OR-Tools),
a **what-if simulator**, interactive geospatial maps and automated report generation.

---

## 1. What makes it different

- **One intelligence layer, three modules** - every module writes into shared
  `monitored_sites`, `risk_assessments`, `model_predictions` and `interventions` tables with
  PostGIS geometry, so risk is normalised onto one 0-100 scale with transparent factors.
- **Real models, honest data** - XGBoost, RandomForest and a spectral land-cover classifier are
  actually trained and served. The demo training data is **synthetic and clearly labelled**;
  every prediction response states it is an estimate, never a measurement, and reports its
  uncertainty and limitations. See [docs/ML_AUDIT.md](docs/ML_AUDIT.md) and
  [docs/MODEL_CARDS.md](docs/MODEL_CARDS.md).
- **Decision support, not dashboards** - Sentinel AI triages the portfolio, the OR-Tools optimiser
  allocates budgets, and reports capture the full evidence chain.

## 2.1 Model credibility & provenance

| Concern | How it is handled |
| --- | --- |
| Data provenance | `ml/datasets/<key>.csv` + optional `.meta.json` sidecar; synthetic generator otherwise. Provenance is stored with each model and shown in model cards. |
| Train/test split | 75/25 holdout with fixed seeds; stratified for the classifier. |
| Evaluation | MAE / RMSE / R² / baseline for regressors; accuracy / balanced accuracy / macro-F1 / majority baseline for the classifier. Metrics are measured, never hardcoded. |
| Uncertainty | Methane: MAE band. Aqua: ±1.96σ across RandomForest trees. Mine class: probability margin + entropy. Kriging: variance surface. |
| Confidence | Documented heuristics (`confidence_basis` in every response) - **not** calibrated probabilities. |
| Persistence | joblib artefact + JSON metadata sidecar in `ml/saved_models`, feature-schema validated at load; stale artefacts are rejected and retrained. |
| Reproducibility | Fixed seeds, deterministic inference, metadata records seed, test size, algorithm and data provenance. |
| Assumed inputs | Every defaulted input is listed in `assumed_inputs` / `inputs_used` provenance in the API response. |
| Limitations | Stored in model metadata and returned with predictions; summarised in the model cards. |

## 2. Tech stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn-style UI components, Lucide icons,
  Recharts, React-Leaflet / Leaflet, React Router.
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2, Pydantic v2, Alembic.
- **Database:** PostgreSQL 18 + PostGIS 3.6 (geography points, GiST index, geometry columns).
- **ML:** scikit-learn, XGBoost, NumPy, Pandas, SciPy.
- **Optimisation:** Google OR-Tools (SCIP/CBC), NetworkX.
- **Geospatial (optional, isolated):** GeoPandas, Rasterio, GDAL, PyKrige, PySAL, TorchGeo,
  eo-learn, EODAG via STAC. Heavy deps are optional - the app runs without them; IDW replaces
  kriging when PyKrige is absent.
- **MLOps:** MLflow / DVC are optional (documented, not required to run).

## 3. Repository structure

```
terrasentinel/
├── backend/
│   ├── app/
│   │   ├── api/routes/        # FastAPI routers
│   │   ├── core/config.py     # settings from .env
│   │   ├── database/         # engine, base, Alembic migrations
│   │   ├── models/           # SQLAlchemy ORM models
│   │   ├── schemas/          # Pydantic contracts
│   │   ├── services/         # business logic
│   │   └── modules/
│   │       ├── methane/      # XGBoost methane risk model
│   │       ├── aqua/         # RandomForest + kriging/IDW
│   │       ├── mine/         # spectral assessment + classifier
│   │       ├── intelligence/ # scoring engine, Sentinel AI, hotspot DBSCAN
│   │       └── optimizer/    # OR-Tools knapsack
│   ├── tests/                # 81 pytest tests
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   └── src/
│       ├── components/       # UI kit, map, charts, evidence panels
│       ├── pages/            # 9 application pages
│       ├── services/api.ts   # typed API client
│       ├── layouts/          # AppShell navigation
│       └── hooks/
├── ml/                       # training + evaluation scripts, saved models
├── geospatial/               # STAC ingestion, spectral processing, hotspot analysis
├── data/                     # demo data notes, processed outputs, metadata
├── reports/                  # generated report files
├── docs/                     # architecture, API, demo script
└── scripts/                  # seed + convenience scripts
```

## 4. Prerequisites (Windows)

- Node.js 18+ (tested on v26)
- Python 3.12
- PostgreSQL 18 with PostGIS (installed at `C:\Program Files\PostgreSQL\18`)

## 5. Setup

### 5.1 Database

Start PostgreSQL (PowerShell as the same user that installed it):

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D "C:\Program Files\PostgreSQL\18\data" start
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -c "CREATE DATABASE terrasentinel;"
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -d terrasentinel -c "CREATE EXTENSION postgis;"
```

> Local auth in this workspace is `trust` for 127.0.0.1 so no password is required.
> For any real deployment use `scram-sha-256` and a strong password in `.env`.

### 5.2 Backend

```powershell
cd C:\ts1\backend
python -m venv .venv              # optional but recommended
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env      # then edit DATABASE_URL if needed
```

Apply schema and load the labelled demo dataset:

```powershell
$env:PYTHONPATH = "C:\ts1\backend"
python -m alembic upgrade head
python C:\ts1\scripts\seed_demo.py
```

Run the API (auto-reload for development):

```powershell
$env:PYTHONPATH = "C:\ts1\backend"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- API docs: http://127.0.0.1:8000/docs
- Health: http://127.0.0.1:8000/api/v1/health

### 5.3 Frontend

```powershell
cd C:\ts1\frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` to `http://127.0.0.1:8000`.

If port 8000 is already used by another service, run the backend on a free port and point the
proxy at it:

```powershell
# backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8010
# frontend (PowerShell)
$env:VITE_BACKEND_TARGET = "http://127.0.0.1:8010"
npm run dev
```

## 6. Testing

```powershell
# Backend (81 tests: API, DB models, ML, geospatial interpolation, optimizer, middleware, E2E)
cd C:\ts1\backend
$env:PYTHONPATH = "C:\ts1\backend"
python -m pytest

# Frontend (13 tests: utils, components, Sentinel AI interactions)
cd C:\ts1\frontend
npm test

# Type checking + production build
npm run build
```

Backend tests use a separate `terrasentinel_test` database (created automatically) and are
skipped with a clear message if PostgreSQL is unavailable.

## 7. Model training and evaluation (extra scripts)

```powershell
cd C:\ts1\backend
$env:PYTHONPATH = "C:\ts1\backend"
python C:\ts1\ml\train_all.py
python C:\ts1\ml\evaluation\evaluate.py
```

## 8. Demo mode

`DEMO_MODE=true` seeds a **synthetic** dataset covering 28 sites across India
(10 landfills, 10 groundwater wells, 8 mining areas). Site names reference real places for
familiarity, but every observation is generated and stored with `is_simulated=true` and shown
with a "Sim" badge in the UI. The platform runs fully offline once installed; only map tiles
require internet (markers still render without them).

Reset and reseed at any time:

```powershell
$env:PYTHONPATH = "C:\ts1\backend"
python C:\ts1\scripts\seed_demo.py --reset
```

## 9. Data sources & attribution

Integrated / integration-ready sources are catalogued in the Data Sources page and API:

- NASA Earthdata / EMIT, Copernicus Sentinel-2, Sentinel-5P/TROPOMI, Landsat (USGS)
- Central Ground Water Board (CGWB), India-WRIS
- OpenStreetMap © OpenStreetMap contributors (ODbL) for basemaps
- TerraSentinel synthetic demo dataset (CC0-style, generated)

STAC discovery helpers live in `geospatial/ingestion/stac_discovery.py`; real datasets can replace
demo data through the same ingestion interface. Licensing and access restrictions are recorded
per dataset.

## 10. Honest limitations

- Satellite methane instruments (TROPOMI ~5.5×7 km; EMIT ~60 m) **cannot** reliably attribute
  emissions to an individual landfill - MethaneMap estimates *investigation priority*, not
  emission rates.
- Groundwater predictions are **model estimates** from water-quality indicators and are **not**
  laboratory-confirmed. Kriging requires PyKrige; IDW is used otherwise.
- Spectral indices (NDVI/NDWI) indicate vegetation/moisture conditions and do **not** prove
  ecological recovery.
- Optimizer benefit scores are transparent estimates, **not** verified environmental impact.
- Exposure (population/ecosystem) is a placeholder until an exposure dataset is integrated.

## 11. Deployment

- **Frontend → Vercel:** build command `npm run build`, output `dist`. Set
  `VITE_API_BASE_URL` to your public backend URL + `/api/v1`.
- **Backend → Render:** start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`,
  set `DATABASE_URL`, `CORS_ORIGINS`, `SECRET_KEY`.
- **Database:** managed PostgreSQL with PostGIS (e.g. Render/Supabase/Neon) - run
  `CREATE EXTENSION postgis;` then `alembic upgrade head`.

## 12. Hackathon demo workflow

See [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) for the 3-minute judge walkthrough and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the architecture decisions.
