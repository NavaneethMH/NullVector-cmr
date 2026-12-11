# Production & Hackathon Readiness Report

> Re-runnable at any time with the commands in section 6.

## 1. Verification runs

| Check | Command | Result |
| --- | --- | --- |
| Backend unit/API/ML/geospatial tests | `python -m pytest` | **81 passed** |
| Frontend unit/interaction tests | `npm test` | **13 passed** |
| Frontend type-check + production build | `npm run build` | **Passed** |
| Database migrations (round-trip) | `alembic upgrade head` → `downgrade base` → `upgrade head` | **Passed** on a scratch DB |
| ML training pipeline | `python ml/train_all.py` | **Passed** (3 models trained and persisted) |
| ML cross-validated evaluation | `python ml/evaluation/evaluate.py` | **Passed** (5-fold CV) |
| API smoke test (every endpoint) | `python scripts/api_smoke.py` | **51/51 passed** |
| Browser sweep (9 pages + dialogs) | in-app browser | **0 application console errors** |
| Key interactions | browser automation | Aqua analyse → uncertainty panel; Optimizer budget 50L→1.5Cr → plan 43→71 interventions; Sentinel AI grounded answer |

## 2. Findings and fixes

| Area | Finding | Fix |
| --- | --- | --- |
| Broken interaction (dev) | Browser tab held a stale Vite HMR runtime (`RefreshRuntime.register is not a function`) after dev-server restarts | Restart dev server + fresh tab; production build verified authoritative. Dev-only artefact, not app code |
| Dependency (npm, high) | `react-router` advisories (open redirect, ReDoS) | Upgraded to `react-router-dom@7`; tests and build re-verified |
| Dependency (npm, moderate) | `esbuild`/`vite` dev-server advisory | Dev-only; Vite pinned to `127.0.0.1`; upgrade requires breaking Vite 8 (documented) |
| Dependency (pip) | `pip check` conflicts (`librosa`, `opencv`, `streamlit`, `langchain-community` vs our pins) | Caused by unrelated globally-installed packages in the shared interpreter; TerraSentinel runs in its own dependency set. Use a venv (README §5.2) for full isolation |
| Security | No request tracing or hardening headers | Added `RequestContextMiddleware` (X-Request-ID, duration, log line) and `SecurityHeadersMiddleware` (nosniff, DENY, referrer policy, permissions policy) |
| Security | No protection on mutating endpoints | Optional `X-API-Key` middleware: disabled in demo mode, enforced automatically when `API_KEY` is set |
| Security | Weak default secret / trust auth | Documented: `.env` is git-ignored, only `.env.example` is committed; local `pg_hba` trust is flagged as local-only; change `SECRET_KEY` and DB auth for any deployment |
| Incorrect/inconsistent calculation | Risk bands differed per module (80/60/35 vs 75/55/30 vs 70/50/30) | Single `risk_level_from_score` (75/55/30) used by every module |
| Misleading visualisation | Score ring colours used different thresholds than risk badges | Ring now takes the backend risk level (`riskColor`), so badge and ring always agree |
| Misleading visualisation | Map legend said "High risk ring" though all markers have a risk-coloured ring | Legend now reads "Ring = risk level" |
| Misleading label | Header pill said "Live demo" | Now "Demo mode" (data is clearly labelled synthetic) |
| Fake-feeling control | Settings "Reduce motion" toggle had no CSS effect | Added real `html.motion-reduce` CSS override |
| Placeholder link | Settings GitHub link pointed to github.com | Replaced with real deployment/source info |
| Performance | Initial JS bundle 972 kB (277 kB gzip) | Route-level `React.lazy` + vendor chunking → **103 kB initial (36 kB gzip)**; charts/maps load on demand |
| Performance | Potential per-request bottlenecks | Measured: overview 284 ms, optimizer curve 225 ms, interpolation 32 ms, listings 16 ms, model cards 8 ms - no bottleneck |
| Missing functionality | Docs lacked models endpoints; tests weren't runnable in CI | API.md updated, `docs/openapi.json` exported, GitHub Actions workflow added |
| Test portability | Test bootstrap ignored credentials in `TEST_DATABASE_URL` | Now parsed via `make_url`, so CI Postgres services work |

## 3. Verified working features

**Platform**
- [x] 9 pages: Command Center, MethaneMap, AquaTrace, MineRegen, Sentinel AI, Intervention Optimizer, Reports & Analytics, Data Sources, Settings
- [x] Responsive shell, sidebar navigation, loading skeletons, empty and error states, toasts
- [x] Interactive Leaflet maps with module/severity/region/search filters
- [x] Offline demo mode (map tiles need internet; markers render without them)

**Database & backend**
- [x] PostgreSQL 18 + PostGIS 3.6, geography points, GiST index, JSONB, Alembic migrations with verified round-trip
- [x] 40 documented API paths, validated inputs (422), 404 handling, health/liveness
- [x] Shared geospatial identifiers across all modules

**Environmental modules**
- [x] MethaneMap: landfill register, risk estimation (XGBoost), TreeSHAP factors, CH4 and risk history, mitigation recommendations
- [x] AquaTrace: 8 water-quality parameters, risk estimation (RandomForest), per-tree uncertainty, exceedance flags, kriging surface with variance
- [x] MineRegen: NDVI/NDWI, land-cover classifier with entropy/margin, change trend, explainable priority with sensitivity range

**Intelligence & decisions**
- [x] Cross-module priority ranking with transparent factors
- [x] DBSCAN hotspot clusters
- [x] Sentinel AI: 6 tools, intent routing, evidence, recommendations, limitations; no LLM required
- [x] OR-Tools optimizer: optimal knapsack, budget slider, budget-benefit curve, what-if scenarios
- [x] Reports: HTML, CSV and PDF generation with executive summary, sources and limitations

**ML credibility**
- [x] Real models trained at runtime on clearly-labelled synthetic demo data (curated CSV drop-in path)
- [x] Train/test splits, holdout metrics, baselines, model cards, persistence with schema validation
- [x] Uncertainty reporting, documented confidence heuristics, per-input provenance
- [x] No fabricated accuracy or measurements anywhere

## 4. Remaining limitations

**Security / production**
- No user authentication or RBAC (optional API key only); add OAuth/JWT before public deployment.
- No rate limiting.
- `DEBUG=true` and a dev `SECRET_KEY` in the local `.env`; set production values.
- Local PostgreSQL uses `trust` auth for 127.0.0.1; configure `scram-sha-256` for any shared machine.
- CORS is restricted to localhost origins by default; set `CORS_ORIGINS` per deployment.

**Data / ML**
- Training data is synthetic demo data; real-world accuracy is unproven.
- Confidence values are heuristics, not calibrated probabilities.
- Kriging uses a fixed linear variogram; DBSCAN epsilon is user-set.
- Satellite rasters are not downloaded/processed in the demo; STAC discovery needs `pystac-client` + network.

**Dependencies**
- Dev-tool advisories remain (Vite/esbuild/vitest) until Vite 8 / Vitest 5 upgrades.
- Shared global Python has unrelated package conflicts - use a venv.
- MLflow/DVC optional (protobuf conflict with OR-Tools); DVC pipeline file provided.

## 5. Deployment readiness

- Frontend: Vercel build `npm run build`, output `dist`, set `VITE_API_BASE_URL`.
- Backend: Render start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`; set `DATABASE_URL`, `CORS_ORIGINS`, `SECRET_KEY`, optionally `API_KEY`.
- Database: managed PostgreSQL + PostGIS; run `CREATE EXTENSION postgis;` then `alembic upgrade head`.
- CI: `.github/workflows/ci.yml` runs backend tests against a PostGIS service, plus frontend tests and build.

## 6. Re-run everything

```powershell
# Backend
cd C:\ts1\backend
$env:PYTHONPATH = "C:\ts1\backend"
python -m pytest

# Frontend
cd C:\ts1\frontend
npm test
npm run build

# API smoke (backend must be running)
python C:\ts1\scripts\api_smoke.py

# ML
python C:\ts1\ml\train_all.py
python C:\ts1\ml\evaluation\evaluate.py
```