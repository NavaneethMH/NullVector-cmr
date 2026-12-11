# TerraSentinel — ML Dataset Provenance

| Dataset | Module | Source | Licence | Status |
|---|---|---|---|---|
| `aqua-1/wells.csv` | AquaTrace | Synthetic demo dataset | N/A (Demo) | `SYNTHETIC` (22 wells) |
| `methane-1/methane_series.csv` | MethaneMap | Synthetic demo dataset | N/A (Demo) | `SYNTHETIC` (35 days) |
| `mine-1/*` | MineRegen | Synthetic demo rasters | N/A (Demo) | `SYNTHETIC` |
| Labelled Land-Cover Points | MineRegen RF | Human verification of candidate points (VHR imagery; field checks for part of the test set) | TBD by labelling team | **PENDING / BLOCKED** (0 of 2,854 candidates verified) |
| Sentinel-2 L2A Collection 1 (`sentinel-2-c1-l2a`, Earth Search), tiles 43PFS/43PGS, 2021-02-01 to 2021-04-30 | MineRegen RF features | Copernicus / ESA, via Element 84 Earth Search on AWS | Copernicus Sentinel data, free and open | **INSPECTED** (36 scenes, 29 used, baseline 05.00) |
| ESA WorldCover 2021 v200, tile N15E075 | MineRegen RF candidate strata (not labels) | ESA / WorldCover consortium, `esa-worldcover` S3 bucket | CC BY 4.0 | **INSPECTED** (windowed reads) |
| Global-scale mining polygons v2 (Maus et al. 2022, doi:10.1594/PANGAEA.942325) | MineRegen RF candidate strata and spatial split | PANGAEA; visual interpretation of 2019 Sentinel-2 mosaic | CC BY-SA 4.0 | **OBTAINED** (SHA-256 `6936e274…3ea1`) |

See `MINEREGEN-DATASET-ACQUISITION.md` for processing history and `MINEREGEN-DATASET-READINESS.md` for limits.
