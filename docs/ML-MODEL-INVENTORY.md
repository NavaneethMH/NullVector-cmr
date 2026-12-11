# TerraSentinel — ML Model Inventory

| Model / Component | Module | Algorithm | Inputs | Target | Status | Training Eligibility |
|---|---|---|---|---|---|---|
| BIS Limit Check | AquaTrace | Rule-based (`water_limits.py`) | pH, TDS, Nitrate, Fluoride, Arsenic, Lead | `WITHIN` / `ABOVE_ACCEPTABLE` / `ABOVE_PERMISSIBLE` | Implemented | Not ML (exact regulatory rule) |
| IDW Interpolation | AquaTrace | Spatial Statistics (`idw.py`) | Well coords + parameter | Spatial grid estimate | Implemented | Not ML (deterministic interpolation) |
| Methane Anomaly | MethaneMap | Rolling 60-day Z-score (`methane_anomaly.py`) | Daily `xch4_ppb` | Potential anomaly flag | Implemented | Unsupervised baseline (no emission labels) |
| NDVI Change | MineRegen | Remote-sensing index (`ndvi_stats.py`) | Sentinel-2 B8, B4 | Loss / No change / Gain | Implemented | Not ML (deterministic index) |
| **Land-Cover RF** | **MineRegen** | **RandomForestClassifier** (`landcover_rf.py`) | Spectral bands + NDVI | Land-cover class | **Pipeline Implemented; Training BLOCKED** | **Eligible (requires >= 50 labelled pts/class)** |
| TerraScan Screening | TerraScan | EXIF + visual review (`terrascan.py`) | Photo + confirmed lat/lon | Visual review cues | Implemented | No trainable CV model in repo |
| Optimiser | Optimisation | Weighted MCDA + 0/1 Knapsack (`optimiser.py`) | Cost, 1–5 ratings, budget | Selected interventions | Implemented | Not ML (operations research) |
