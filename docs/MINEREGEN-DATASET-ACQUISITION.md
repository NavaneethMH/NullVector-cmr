# MineRegen — Real-World Dataset Acquisition (Stage 4.6)

Model: `mineregen-rf-v1` (`backend/app/analysis/landcover_rf.py`, registry entry in `backend/app/ml/registry.py`).
Audit date: 2026-12-11. Status: **acquisition plan complete; no training labels exist yet.**

This document records what was checked, which sources were actually opened, and how to rebuild the dataset.
Readiness and blockers are in [`MINEREGEN-DATASET-READINESS.md`](MINEREGEN-DATASET-READINESS.md).

---

## 1. What exists today

| Item | Current state | Source |
|---|---|---|
| Model | `RandomForestClassifier`, 100 trees, one `GroupShuffleSplit` (20 % of groups held out) | `landcover_rf.py` |
| Features | `B2, B3, B4, B8, NDVI` | `registry.py` |
| Minimum samples | `min_per_class = 50`, checked on the **whole** dataset before splitting | `validate_training_dataset` |
| Classes named so far | vegetation, bare soil, water, mine pit, built-up | `ML-TRAINING-REPORT.md` |
| Geographic area | `mine-1`, "Ballari Iron-Ore Mining Belt (Demo)", bbox lon 76.89–76.95, lat 15.11–15.17 (≈ 6.4 × 6.6 km) | `backend/data/mine-1/meta.json` |
| Data in `mine-1` | Synthetic NDVI PNGs; no real imagery, no labels | `meta.json` (`evidence_class: SYNTHETIC`) |

### Finding 1: the existing AOI is Ballari city, not the mining belt

ESA WorldCover 2021 was read directly over the `mine-1` bounding box (518,400 pixels):

| WorldCover 2021 class | Share of `mine-1` AOI |
|---|---|
| Built-up | 50.9 % |
| Cropland | 24.8 % |
| Tree cover | 7.5 % |
| Grassland | 7.4 % |
| Shrubland | 7.0 % |
| Bare / sparse vegetation | 2.4 % |
| Permanent water | 0.1 % |

None of the 1,204 Indian polygons in Maus et al. (2022) v2 intersect this box. The name "Iron-Ore Mining Belt" does not match its content.
A mining-disturbance classifier cannot be trained or validated here. **A new AOI is required** (section 3).

---

## 2. Sources evaluated

All sources below were opened from this environment on the audit date unless marked otherwise.

| Source | Role | Access tested | Credentials | Licence | Verdict |
|---|---|---|---|---|---|
| **Sentinel-2 L2A, Collection 1** (`sentinel-2-c1-l2a`, Earth Search on AWS) | Features (B2, B3, B4, B8; SCL for masking) | Yes: STAC search, pixel reads | None | Copernicus Sentinel data, free and open | **Use** |
| Sentinel-2 L2A (`sentinel-2-l2a`, Earth Search) | — | Yes | None | Same | **Do not use.** Lists every 2021 date twice (old baseline 02.14 and reprocessed 05.00) with different value conventions |
| **ESA WorldCover 2021 v200** (`esa-worldcover` S3 bucket, tile `N15E075`) | Candidate strata only, never labels | Yes: windowed COG reads | None | CC BY 4.0 | **Use for candidate selection** |
| **Maus et al. (2022) Global-scale mining polygons v2** (PANGAEA, doi:10.1594/PANGAEA.942325) | Mining-area strata; defines mine complexes for the split | Yes: downloaded and opened (`global_mining_polygons_v2.gpkg`, 24,657,920 bytes, SHA-256 `6936e274…3ea1`) | None for single files (the all-files ZIP needs a PANGAEA account) | CC BY-SA 4.0 | **Use for candidate selection and split design** |
| Google Dynamic World | Considered as label source | Not found in Planetary Computer or Earth Search catalogues; Earth Engine not tested | Earth Engine: a Google account with a Cloud project registered for Earth Engine | CC BY 4.0 (per Google) | **Not recommended** (see 2.2) |
| OpenStreetMap `landuse=quarry` | Optional cross-check | Overpass API blocked by this environment's network proxy; main OSM API reachable but must not be used for bulk reads | None | ODbL | **Not used** (unverified) |
| Copernicus Data Space Ecosystem | Alternative Sentinel-2 source | STAC catalogue reachable; download not tested | Free CDSE account (OAuth client) for downloads; config already expects `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` | Copernicus | Not needed: Earth Search provides the same L2A data without credentials |

### 2.1 ESA WorldCover 2021: usable for candidates, not as labels

WorldCover was cross-tabulated against the Maus mining polygons over the candidate AOI (section 3; 21.7 M pixels):

| WorldCover class | Inside mapped mining areas | Outside mapped mining areas |
|---|---|---|
| Shrubland | 40.8 % | 43.0 % |
| Bare / sparse vegetation | **19.9 %** | 1.3 % |
| Tree cover | 18.4 % | 8.5 % |
| Built-up | 7.7 % | 3.1 % |
| Grassland | 6.6 % | 4.5 % |
| Cropland | 4.4 % | 38.7 % |
| Water | 2.1 % | 0.8 % |

What this shows:

- **WorldCover has no mining class.** Mining land is split across shrubland, bare, tree cover and built-up.
- **"Bare / sparse vegetation" does not separate mining from natural bare land.** Of 570,120 bare pixels, 53.8 % are inside mining polygons and 46.2 % are outside.
- WorldCover is itself a model output trained on Sentinel-2 (and Sentinel-1). Using it as labels for a Sentinel-2 Random Forest would make the model learn WorldCover, and accuracy measured against it would not be independent.

Use: only to *find* candidate locations for each class. Every label must come from human verification (section 6).
Before relying on any WorldCover class as a stratum, read its class-level accuracy in the producer's v200 validation report (not downloaded in this audit).

### 2.2 Google Dynamic World: not recommended

- It is a per-scene deep-learning prediction from Sentinel-2, the same sensor as our features. Training on it is training on another model's output; the same circularity as WorldCover, but noisier per scene.
- Its "bare" class has the same problem: no mining class, no split between mining and natural bare ground.
- Access requires Earth Engine credentials that are not configured here.

It may be used later as one of several inputs a verifier looks at, never as a label.

### 2.3 Maus et al. (2022) mining polygons: the best available mining reference, with limits

- Drawn by people interpreting the **2019** Sentinel-2 cloudless mosaic (EOX s2maps), inside a 10 km buffer of mines listed in the S&P database. This is visual interpretation, not field survey.
- Polygons cover the whole mining footprint: pits, dumps, tailings, ponds, processing plants **and** vegetated land inside the lease. Only 19.9 % of polygon area is bare in WorldCover. So "inside a polygon" ≠ "mining-disturbed surface".
- Two years older than the 2021 imagery. Mines that expanded after 2019, or small/artisanal sites not near a listed mine, are missing.
- Licence is CC BY-SA 4.0 (share-alike): derived datasets that include the polygons must use the same licence. Record this before publishing any derived files.

---

## 3. Recommended area of interest

| | Value |
|---|---|
| Name | Ballari iron-ore belt (candidate AOI) |
| Bounding box | lon 76.38–76.96, lat 14.98–15.26 (≈ 62 × 31 km) |
| How it was chosen | Bounding box of the 50 Maus v2 polygons inside a Ballari-region search box (lon 75.7–77.2, lat 14.5–15.9) |
| Mapped mining area | 132.4 km² in 50 polygons; 21 separate mine complexes when polygons within 500 m are merged |
| Largest complex | 52.7 km² (≈ 40 % of all mapped mining area) |
| Densest window | lon 76.60–76.75, lat 15.05–15.20: ≈ 60 km² of mapped mining |
| Sentinel-2 tiles | `43PFS` (covers the AOI up to lon ≈ 76.95) and `43PGS` (data from lon ≈ 76.85 east) |
| WorldCover tile | `N15E075` (covers lat 15–18 only) |

**Coverage gap:** WorldCover tile `N15E075` starts at lat 15.0. The AOI goes to lat 14.98, so the southernmost ≈ 2 km strip needs tile `N12E075`. The pipeline currently reads only `N15E075`; pixels south of 15.0 come back as no data (class 0) and are never selected as candidates. They are not silently filled. Add the second tile before relying on that strip.

The existing `mine-1` demo site is left unchanged. Whether to move it to this AOI is a product decision, not part of this stage.

---

## 4. Imagery and reference period

| Choice | Value | Reason |
|---|---|---|
| Collection | `sentinel-2-c1-l2a` (Earth Search) | One processing baseline (05.00) for all of 2021; no duplicate versions |
| Period | 2021-02-01 to 2021-04-30 | Same year as WorldCover 2021; the only long clear window (see table) |
| Scene filter | Scene cloud ≤ 10 % | 29 of 36 scenes pass; 15 clear dates on tile `43PFS` |
| Composite | Per-pixel median of clear observations, per band | Reduces noise from any single date |
| Minimum clear observations | 3 per point | Below this, features are left empty, not filled in |

Sentinel-2 L2A scenes over the AOI in 2021 (`sentinel-2-l2a` collection, both tiles, counted per item):

| Month | Scenes | ≤ 10 % cloud | Median cloud |
|---|---|---|---|
| Jan | 28 | 12 | 45.3 % |
| Feb | 24 | 24 | 0.0 % |
| Mar | 34 | 23 | 0.7 % |
| Apr | 33 | 29 | 0.9 % |
| May | 28 | 11 | 18.6 % |
| Jun–Nov | 147 | 4 | 46–98 % |
| Dec | 24 | 16 | 3.1 % |

(These counts include the duplicate processing versions in that collection; they show seasonality, not the number of usable dates.)

**Seasonal caveat:** February–April is the dry season. Deciduous scrub is leafless and harvested fields are bare, so natural bare land, fallow cropland and mining land look more alike than at any other time. This is the main risk to the mining vs. natural barren distinction. A second, post-monsoon composite (December 2021) would help, but the current registry features are a single date-set (`B2, B3, B4, B8, NDVI`). Changing features is a model change and is out of scope for this stage; it is listed as a recommendation in the readiness document.

### 4.1 Pixel-level facts checked on real scenes

Checked on tile `43PFS`, 2021-02-10, a 2 × 2 km window over the largest mine complex (lon 76.677, lat 15.173):

| Fact | Evidence | Consequence in the pipeline |
|---|---|---|
| Collection 1 values are stored with +1000 offset | Same pixels: C1 median DN minus `sentinel-2-l2a` (`_1_`) median DN = **+1000** in B2, B4 and B8 | Reflectance = DN × 0.0001 − 0.1, read from each asset's `raster:bands` metadata. The script stops if that metadata is missing. Collections are never mixed |
| The old collection has two versions per date | e.g. `S2B_43PFS_20210210_0_L2A` (baseline 02.14) and `_1_L2A` (05.00) | Avoided by using Collection 1 only |
| Reflectance scaling is not in the GeoTIFF itself | `src.scales` reports 1.0 for `uint16` bands | Scale/offset taken from STAC metadata, not from the file |
| `0` means no data | Declared `nodata=0` | Converted to missing (NaN); never used as reflectance |
| SCL is 20 m, bands are 10 m | `res` 20 vs 10 | SCL is read at the point location (nearest 20 m cell) |
| SCL classes 2 and 7 cover mine surfaces | Same window: class 2 "dark area" = 4,610 px in baseline 02.14 vs 511 in 05.00; class 7 "unclassified" = 34 % of the window | Only 0, 1, 3, 8, 9, 10, 11 are masked. Masking 2 or 7, as many recipes do, would remove mining pixels selectively |
| Grids differ | Sentinel-2: EPSG:32643, 10 m. WorldCover: EPSG:4326, 8.33 × 10⁻⁵ ° (≈ 9.3 × 9.0 m) | Labels are never resampled; points are taken at WorldCover pixel centres, 2-pixel edges are dropped, and features are read at those coordinates |

---

## 5. Proposed classes

The existing class list ("bare soil", "mine pit") cannot express the required distinction: "bare soil" mixes natural barren land and fallow fields, and "mine pit" leaves out dumps, benches and haul roads. Proposed:

| Class | Definition | Replaces | Candidate stratum (not a label) |
|---|---|---|---|
| `mining_disturbed` | Exposed land created by mining: pits, benches, haul roads, waste dumps, tailings | mine pit | Inside a Maus polygon **and** WorldCover bare/sparse |
| `natural_barren` | Naturally bare or very sparse ground (rock outcrop, natural bare soil), no sign of mining | part of bare soil | WorldCover bare/sparse **and** > 1 km from any Maus polygon |
| `tree_cover` | Tree canopy, including plantations | part of vegetation | WorldCover tree cover, outside polygons |
| `shrub_grass` | Natural or semi-natural shrubland and grassland | part of vegetation | WorldCover shrubland/grassland, outside polygons |
| `cropland` | Cultivated land, including fallow or harvested fields | part of bare soil | WorldCover cropland, outside polygons |
| `built_up` | Buildings, roads, settlements outside mining leases | built-up | WorldCover built-up, outside polygons |
| `water` | Open water, including mine-pit water (note the mining context) | water | WorldCover permanent water |

Verifiers may also mark a point `reject` (unclear, mixed pixel, or none of the above). Rejected points are dropped, not reassigned.

Not proposed for v1: a separate "revegetated mine land" class. It matters for MineRegen's purpose, but it cannot be told apart reliably from imagery alone without lease and reclamation records. Verifiers should record it in `notes` so a later version can use it.

---

## 6. Independent labels (required)

No source found in this audit provides independent ground truth for this AOI. Labels must be created by people:

1. **Who:** at least two verifiers per point, working independently. Neither should see the `candidate_class` column while labelling (hide it in the labelling sheet).
2. **What they look at:** very-high-resolution imagery dated as close to Feb–Apr 2021 as possible (e.g. Google Earth historical imagery), plus the Sentinel-2 true-colour composite for the same period. Record the imagery source and date for each point in `verification_imagery`.
3. **Disagreements:** a third person decides, or the point is rejected. Report agreement (e.g. Cohen's kappa) per class.
4. **Test set:** the `test` split must be labelled with the same care, and ideally with field visits to a sample of points by a partner (e.g. Karnataka Department of Mines and Geology, a university geology/remote-sensing group). Field-checked points are the only labels in this design that could be called ground truth.
5. **Recording:** fill `verified_class`, `verifier`, `verification_date`, `verification_imagery`, `notes` in `candidates.csv`. The pipeline refuses any row where these are missing.

Until this is done, any accuracy number would describe agreement with WorldCover/Maus, not real-world accuracy, and must not be reported as such.

---

## 7. Spatially separated train / validation / test design

| Rule | Setting | Why |
|---|---|---|
| Mining points split by **mine complex** | Polygons within 500 m merged → 21 complexes; whole complexes assigned to one split, balanced by mapped area | Pixels from the same mine are highly similar; splitting a mine across sets leaks |
| Achieved mining-area share | train 0.60 / validation 0.20 / test 0.20 | Checked by the pipeline (`candidates_summary.json`) |
| Everything else split by **2 km blocks** | 15 × 32 = 480 blocks; blocks touching a complex inherit its split; others assigned at random (seed 20211). Result: 246 train, 108 validation, 108 test, 18 excluded (they touch complexes in different splits) | Spatial autocorrelation in Sentinel-2 extends well beyond one pixel |
| Guard buffer | Points within 500 m of a block in a different split are dropped | Stops near-identical neighbours landing in different splits |
| Point spacing | ≥ 200 m between points in the same class and split | Reduces duplicate information within a split |
| Edge pixels | 2-pixel erosion of every candidate pool | Class boundaries are where WorldCover and Maus are least reliable |

The existing `train_landcover_rf` does one `GroupShuffleSplit` by itself and has no validation set. To use this design without changing the model code, pass the assembled table's `spatial_group` column as `spatial_groups`. A proper fixed train/validation/test split needs a change to the training function, which is outside this stage.

---

## 8. Reproducible pipeline

Code: `backend/scripts/mineregen_dataset/` (`prepare_dataset.py`, `config.json`). Outputs go to `backend/raw_data/mineregen/`, which is git-ignored.

```bash
cd backend
pip install -r requirements-scripts.txt
```

```bash
python scripts/mineregen_dataset/prepare_dataset.py manifest
```

```bash
python scripts/mineregen_dataset/prepare_dataset.py candidates
```

```bash
python scripts/mineregen_dataset/prepare_dataset.py features
```

Then people fill in the verification columns of `backend/raw_data/mineregen/candidates.csv` (section 6), and:

```bash
python scripts/mineregen_dataset/prepare_dataset.py assemble
```

```bash
python scripts/mineregen_dataset/prepare_dataset.py check
```

| Step | Does | Writes |
|---|---|---|
| `manifest` | Downloads the Maus polygons and stops if the SHA-256 differs; records WorldCover tile info and every Sentinel-2 scene (id, date, tile, cloud, baseline, used or not) | `manifest.json`, `global_mining_polygons_v2.gpkg` |
| `candidates` | Builds candidate pools, mine complexes, blocks, guard buffer and the split; samples up to 150 points per class per split | `candidates.csv`, `candidates_summary.json` |
| `features` | For each point and each clear scene: reads B2, B3, B4, B8 and SCL, converts to reflectance with the STAC scale/offset, masks only cloud/shadow/snow/no-data SCL classes, keeps one observation per date, takes the per-band median and computes NDVI. Fewer than 3 clear observations → features left empty | `features.csv` |
| `assemble` | Keeps only rows with a verified class and verifier details, and with features; reports every exclusion by reason | `training_table.csv`, `assemble_summary.json` |
| `check` | ≥ 50 verified samples per class **per split**, no spatial group shared between splits, no missing features | `readiness_report.json` (`READY` / `BLOCKED`) |

Behind an HTTPS proxy, GDAL needs the proxy's CA bundle (e.g. `CURL_CA_BUNDLE=/path/to/ca-bundle.crt`).

Tested with Python 3.13, rasterio 1.5.2, geopandas 1.2.1, shapely 2.2.0, pyogrio 0.13.0, pyproj 3.8.0, scipy 1.18.1, pystac-client 0.9.1. `requirements-scripts.txt` still pins older rasterio/geopandas/shapely for the existing scripts; the pipeline uses no features newer than those pins, but it was not run with them.

### What has actually been obtained in this audit

| File | Obtained | Inspected |
|---|---|---|
| Maus v2 `global_mining_polygons_v2.gpkg` | Yes (24.7 MB, hash recorded) | Yes: 44,929 polygons; 1,204 in India; 50 in the Ballari region |
| WorldCover 2021 `N15E075` | Windowed reads only (not the whole tile) | Yes: class shares for both AOIs, cross-tab with mining polygons |
| Sentinel-2 C1 L2A, Feb–Apr 2021 | STAC metadata for 36 scenes; pixel reads at sample points | Yes: value conventions, SCL behaviour, offset check |
| Verified labels | **No** | — |
| Full-AOI composite | **No** (not needed: features are read at points) | — |
