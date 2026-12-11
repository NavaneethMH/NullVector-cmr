# TerraSentinel — Phase 2 Scientific & Data Validation Report

## 1. Real-Data Availability
- **AquaTrace (CGWB / India-WRIS)**: External portal access not available in this environment. `aqua-1` remains clearly labelled `SYNTHETIC` (22 wells). Technical-user CSV upload (`POST /api/aquatrace/upload`) is now implemented so real CGWB/lab CSVs can be analysed directly.
- **MethaneMap (Sentinel-5P TROPOMI)**: Copernicus Data Space / GEE credentials not available in this environment. `methane-1` remains clearly labelled `SYNTHETIC` (35 valid days).
- **MineRegen (Sentinel-2 L2A)**: Copernicus Data Space / GEE credentials not available in this environment. `mine-1` remains clearly labelled `SYNTHETIC`.

## 2. Scientific Validation Results
- **AquaTrace (IDW)**: Leave-one-out cross-validation is computed dynamically per request (`validation.mae` in `/api/aquatrace/idw`). Kriging (PyKrige) was not added because the current dataset is synthetic; Kriging remains deferred until real field/CGWB data is loaded.
- **MethaneMap (Rolling Z-Score)**: Evaluated on `methane-1` (35 valid days, `sufficient_data = true`). Anomalies are explicitly labelled as area-level signals (~5.5 × 7 km pixel), never confirmed landfill leaks.
- **MineRegen (NDVI Change)**: Thresholds (±0.2) and hectare area statistics are verified in unit tests (`test_ndvi_stats`). Visual validation against high-resolution historical imagery is blocked until real Sentinel-2 scenes are ingested.

## 3. Expert Feedback Status
- **Blocker**: External interviews with 3–5 environmental researchers/officers could not be conducted in this environment. No fabricated feedback is recorded.
