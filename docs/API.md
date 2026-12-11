# TerraSentinel - API Reference

Base URL: `http://127.0.0.1:8000/api/v1`
Interactive docs: `http://127.0.0.1:8000/docs` (Swagger) and `/redoc`.

## Health

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | App, database and demo-mode status |
| GET | `/health/live` | Liveness probe |

## Sites (shared geospatial entities)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/sites?module=&region=&status=&search=&limit=&offset=` | List monitored sites |
| GET | `/sites/regions` | Distinct regions |
| POST | `/sites` | Register a site (name, module, lat/lon, region) |
| GET | `/sites/{id}` | Site detail |
| PATCH | `/sites/{id}` | Update site |
| DELETE | `/sites/{id}` | Delete site (cascades) |

## Command Center

| Method | Path | Description |
| --- | --- | --- |
| GET | `/command-center/overview` | Unified portfolio: risk index, distribution, module summary, high-risk locations, recent events |
| GET | `/command-center/hotspots?module=&min_score=` | Latest assessments above a score |
| GET | `/command-center/hotspot-clusters?eps_km=&min_samples=` | DBSCAN spatial clusters of elevated-risk sites |
| GET | `/command-center/priority-ranking?limit=` | Explainable cross-module priority score per site |

## Models

| Method | Path | Description |
| --- | --- | --- |
| GET | `/models/cards` | Model cards for all three modules: metrics, provenance, confidence basis, limitations |
| GET | `/models/registry` | Persisted model registry (version, metrics, dataset source, simulated flag) |
| GET | `/command-center/hotspot-clusters?eps_km=&min_samples=` | DBSCAN spatial clusters of elevated-risk sites |
| GET | `/command-center/priority-ranking?limit=` | Explainable cross-module priority score per site |

## MethaneMap

| Method | Path | Description |
| --- | --- | --- |
| GET | `/methane/landfills` | Landfill register with latest risk |
| GET | `/methane/model-metrics` | Model card (MAE, R², synthetic dataset label) |
| POST | `/methane/predict` | Predict from supplied features (records assessment) |
| GET | `/methane/sites/{id}` | Landfill detail, CH4 history, risk history |
| POST | `/methane/sites/{id}/analyze` | Run the model from stored observations |

## AquaTrace

| Method | Path | Description |
| --- | --- | --- |
| GET | `/aqua/wells` | Groundwater wells with latest indicators |
| GET | `/aqua/model-metrics` | Model card |
| POST | `/aqua/predict` | Predict from supplied water-quality indicators |
| GET | `/aqua/sites/{id}` | Well detail and per-parameter history |
| POST | `/aqua/sites/{id}/analyze` | Run the model from stored observations |
| GET | `/aqua/interpolation` | Interpolated risk surface (kriging if PyKrige, else IDW) with sampling density |

## MineRegen

| Method | Path | Description |
| --- | --- | --- |
| GET | `/mine/mines` | Mining register with NDVI/NDWI and priority |
| GET | `/mine/model-metrics` | Model card for the spectral classifier |
| POST | `/mine/classify` | Land-cover class from spectral values |
| POST | `/mine/assess` | Explainable restoration priority assessment |
| GET | `/mine/sites/{id}` | NDVI/NDWI history and priority history |
| POST | `/mine/sites/{id}/analyze` | Analyse stored spectral history |

## Sentinel AI

| Method | Path | Description |
| --- | --- | --- |
| POST | `/sentinel-ai/query` | Ask a natural-language question; body `{query, module?, region?}` |
| GET | `/sentinel-ai/tools` | Tool catalogue and limitations |

Response includes `answer`, `intent`, `tool_calls`, `evidence`, `recommendations`, `sites`,
`limitations`, `llm_used`, `fallback_engine`. The local engine is deterministic and never
invents measurements.

## Intervention Optimizer

| Method | Path | Description |
| --- | --- | --- |
| POST | `/optimizer/run` | Solve knapsack: `{budget, module?, min_feasibility?, max_items?, include_completed?}` |
| GET | `/optimizer/curve` | Expected benefit vs budget (16 points, not persisted) |
| POST | `/optimizer/what-if` | Baseline vs re-weighted scenario comparison |
| GET | `/optimizer/runs` | Recent persisted optimisation runs |

## Reports

| Method | Path | Description |
| --- | --- | --- |
| POST | `/reports/generate` | `{site_id?, title?, format: html|csv|pdf}` |
| GET | `/reports` | Generated report library |
| GET | `/reports/{id}/download` | Download/open the report file |

## Data Sources

| Method | Path | Description |
| --- | --- | --- |
| GET | `/data-sources` | Source catalogue with status, licence, attribution |
| GET | `/data-sources/datasets` | Dataset metadata stored in the database |

## Error format

FastAPI returns `{"detail": "..."}` with standard codes: `404` not found, `422` validation error,
`500` server error (no internal details leaked), `501` optional feature unavailable (e.g. PDF
renderer missing).
