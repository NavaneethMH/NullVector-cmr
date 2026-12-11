# TerraSentinel — ML Training & Evaluation Report (Stage 4.5)

## Summary
- **Total Eligible Trainable Models**: 1 (`mineregen-rf-v1` in `backend/app/analysis/landcover_rf.py`)
- **Trained on Real Data**: 0
- **Status**: **BLOCKED** (no real labelled Sentinel-2 land-cover dataset is available in this environment).

## MineRegen Land-Cover Random Forest (`mineregen-rf-v1`)
- **Algorithm**: `RandomForestClassifier` with `GroupShuffleSplit` spatial validation.
- **Training / Validation / Test Samples**: 0 real samples (pipeline unit-tested on synthetic arrays in `test_wp4d.py` only).
- **Evaluation Metrics**: Not reported (synthetic-array test metrics are not real-world accuracy).
- **Blocker**: Requires >= 50 authoritative labelled points per land-cover class (vegetation, bare soil, water, mine pit, built-up) from Sentinel-2 L2A imagery.
