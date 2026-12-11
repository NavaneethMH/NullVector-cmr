# ML & Geospatial Module Audit

> Audited on the current repository state. Every row states what the component
> actually uses. "Synthetic (labelled)" means generated demo data stored with
> `is_simulated=true`; it is never presented as a real measurement.

## 1. Component inventory

| # | Component | Location | Data used | Method | Status |
|---|---|---|---|---|---|
| 1 | MethaneMap landfill risk estimator | `backend/app/modules/methane/ml.py` | Synthetic (labelled) unless `ml/datasets/methane_training.csv` exists | XGBoost regressor, train/test split, TreeSHAP, MAE band | **Real trained model** |
| 2 | AquaTrace contamination-risk estimator | `backend/app/modules/aqua/ml.py` | Synthetic (labelled) unless `ml/datasets/aqua_training.csv` exists | RandomForest regressor, train/test split, per-tree uncertainty | **Real trained model** |
| 3 | MineRegen land-cover classifier | `backend/app/modules/mine/ml.py` | Synthetic (labelled) unless `ml/datasets/mine_spectral_training.csv` exists | RandomForest classifier, stratified split, entropy/margin uncertainty | **Real trained model** |
| 4 | MineRegen restoration priority | `backend/app/modules/mine/ml.py::assess` | Derived from spectral fractions + site parameters | Explainable weighted index with ±10% weight sensitivity range | **Explainable index (not ML)** |
| 5 | Environmental priority ranking | `backend/app/modules/intelligence/scoring.py` | Latest stored risk assessments | Configurable weighted scoring, factors explained | **Explainable index** |
| 6 | Hotspot clustering | `backend/app/modules/intelligence/hotspots.py` | Stored site coordinates + risk scores | DBSCAN (risk-weighted, km approximation) | **Real algorithm** |
| 7 | Groundwater interpolation | `backend/app/modules/aqua/ml.py::interpolate_surface` | Stored well coordinates + risk scores | Ordinary kriging (PyKrige) with variance surface; IDW fallback | **Real geostatistics** |
| 8 | Spectral indices | `geospatial/processing/spectral_indices.py` | Raster arrays | NumPy NDVI/NDWI/NBR; Rasterio optional for GeoTIFF I/O | **Real math** |
| 9 | STAC satellite discovery | `geospatial/ingestion/stac_discovery.py` | Live STAC if `pystac-client` installed | pystac-client search; explicit offline status otherwise | **Integration-ready** |
| 10 | Satellite mission catalogue | `geospatial/satellite/sentinel_sources.py` | Static reference metadata | Resolution/limitation documentation | **Reference data** |
| 11 | Sentinel AI assistant | `backend/app/modules/intelligence/sentinel_ai.py` | Live database records | Intent parsing + structured tool calls; no LLM required | **Real retrieval** |
| 12 | Intervention optimizer | `backend/app/modules/optimizer/solver.py` | Stored intervention benefit estimates | OR-Tools 0-1 knapsack (SCIP/CBC), greedy fallback | **Real optimisation on estimated benefits** |
| 13 | Demo environmental dataset | `backend/app/services/seed_service.py` | Generated | Domain-informed synthetic profiles, stored labelled | **Simulated** |

## 2. What each model actually does

### 2.1 MethaneMap (`methane-xgb-v1.2.0`)
- Preprocessing: explicit feature frame, float casting, target clipped to 0..1.
- Split: 75/25 holdout with fixed seed 42. Metrics: MAE, RMSE, R² and a mean-baseline MAE.
- Evaluation: holdout only (see `ml/evaluation/evaluate.py` for 5-fold CV on the demo data).
- Explanation: local TreeSHAP contributions (falls back to labelled global split importance).
- Uncertainty: ±1 × holdout MAE band, explicitly not a calibrated prediction interval.
- Confidence: documented heuristic (input completeness + score margin), not a probability.
- Persistence: joblib + JSON sidecar with feature schema validation at load.

### 2.2 AquaTrace (`aqua-risk-v1.2.0`)
- Same preprocessing/split/evaluation pattern; metrics include MAE, RMSE, R², baseline.
- Uncertainty: σ across the 180 individual tree predictions → approximate 95% interval.
- Confidence: documented heuristic combining ensemble agreement and input completeness.
- Spatial analysis: ordinary kriging with a linear variogram; the kriging variance
  surface and mean std are returned. IDW (no variance) is used only if PyKrige is absent.
- Persistence: joblib + JSON sidecar with feature schema validation.

### 2.3 MineRegen (`mine-regen-v1.2.0`)
- Classifier: RandomForest with stratified split; accuracy, balanced accuracy, macro-F1 and
  majority-baseline accuracy are all reported (class imbalance is visible, not hidden).
- Uncertainty: probability margin and normalised entropy per classification.
- Priority index: transparent weighted sum of severity, sensitivity, expected benefit,
  feasibility and evidence confidence; a ±10% weight perturbation range is reported.
- Persistence: joblib + JSON sidecar with class/feature schema validation.

## 3. Hardcoded / assumed values audit

All remaining assumptions are now **declared in the API response** rather than silently injected.

| Assumption | Where | Handling |
|---|---|---|
| Wind speed, temperature for methane analysis | `backend/app/api/routes/methane.py` | Read from stored observations when present; otherwise marked `assumed_default` in `inputs_used` and listed in `assumed_inputs` |
| Landfill area, gas collection, cover, years, waste volume | `backend/app/api/routes/methane.py` | Read from `landfill_sites` columns (added `years_operational`, `waste_volume_tons` in migration `da800adea0e1`); provenance per input |
| Missing groundwater parameters | `backend/api/routes/aqua.py` | Neutral defaults, listed in `assumed_inputs` |
| Disturbance fraction, slope, rainfall, closure age for mine analysis | `backend/app/api/routes/mine.py` | Listed in `assumed_inputs`; also stated in model limitations |
| BIS-10500-inspired limits | `backend/app/modules/aqua/ml.py` | Documented as indicative domain assumptions, not regulatory advice |
| Intervention costs and benefit scores | `backend/app/services/seed_service.py` | Clearly labelled estimates in the optimizer disclaimer |
| Demo site observations | `backend/app/services/seed_service.py` | `is_simulated=true`, "Sim" badge in UI, synthetic source names |

No prediction is hardcoded: every score is computed by a trained model or an
explicitly documented formula at request time.

## 4. Verification

- `backend/tests/test_ml.py` – model training, prediction direction, index math.
- `backend/tests/test_ml_pipelines.py` – persistence round-trip, stale-schema rejection,
  determinism, uncertainty intervals, priority sensitivity range, provenance.
- `backend/tests/test_geospatial.py` – spectral index math and clean raster fallback.
- `backend/tests/test_models_api.py` – model cards, input provenance, uncertainty in API responses.
- `backend/tests/test_intelligence_layer.py` – hotspot clustering and priority ranking.

Run:
```powershell
cd C:\ts1\backend
$env:PYTHONPATH = "C:\ts1\backend"
python -m pytest
```

## 5. Known gaps (honest)

- Training data is synthetic demo data; the drop-in path for curated CSVs exists but no real
  labelled environmental dataset ships with the repository.
- Confidence scores are heuristics, not calibrated probabilities (stated everywhere they appear).
- Kriging assumes a linear variogram; no cross-validation-based variogram selection yet.
- DBSCAN epsilon is a user-set parameter, not learned.
- STAC discovery requires `pystac-client` and network access; the offline demo does not depend on it.
- Satellite rasters are not downloaded or processed in the demo; raster helpers are provided for
  when `rasterio`/GDAL are installed.
