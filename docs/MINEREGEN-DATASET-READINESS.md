# MineRegen — Dataset Readiness (Stage 4.6)

Model: `mineregen-rf-v1`. Audit date: 2026-12-11.

## Verdict: NOT READY for training

The sources, imagery and sample design are in place and reproducible. **There are no verified labels**, and no source checked in this audit can supply them. Training must not start until the blockers in section 5 are cleared.
Acquisition details and the pipeline are in [`MINEREGEN-DATASET-ACQUISITION.md`](MINEREGEN-DATASET-ACQUISITION.md).

---

## 1. Task checklist

| # | Task | Result |
|---|---|---|
| 1 | Existing area and classes | `mine-1` bbox lon 76.89–76.95, lat 15.11–15.17. Classes named: vegetation, bare soil, water, mine pit, built-up. **The AOI is Ballari city (50.9 % built-up, 2.4 % bare) and contains no mapped mining.** |
| 2 | Pipeline and features | `RandomForestClassifier`; features `B2, B3, B4, B8, NDVI`; one `GroupShuffleSplit` (20 % of groups); `min_per_class = 50` on the whole dataset |
| 3 | WorldCover 2021 / Dynamic World | WorldCover: accessible, no credentials, CC BY 4.0, **candidates only**. Dynamic World: Earth Engine only, model output, **not recommended** |
| 4 | Sentinel-2 L2A | `sentinel-2-c1-l2a` on Earth Search, tiles 43PFS/43PGS, Feb–Apr 2021: 36 scenes, 29 ≤ 10 % cloud, all baseline 05.00 |
| 5 | Are available labels reliable enough? | **No.** Inside mapped mining areas WorldCover reports only 19.9 % bare; 46.2 % of its bare pixels lie outside mining. Neither WorldCover nor Dynamic World has a mining class |
| 6 | Need for independent labels | **Required** for every split; field checks recommended for the test split |
| 7 | Balance, coverage, resolution, time | Section 3 |
| 8 | Spatially separated splits | Designed and implemented: mine complexes + 2 km blocks + 500 m guard buffer |
| 9 | Minimum sample requirement | 50 per class is checked only on the total, not per split (section 4) |
| 10 | Reproducible pipeline | `backend/scripts/mineregen_dataset/`; `manifest` and `candidates` run end to end; `features` run on a subset (section 6) |

---

## 2. What may and may not be claimed

| Claim | Allowed? |
|---|---|
| "Candidate points were selected using WorldCover 2021 and Maus et al. (2022) v2" | Yes |
| "Labels are WorldCover classes" / "ground truth from WorldCover or Dynamic World" | **No** |
| "Maus polygons are field-verified mining boundaries" | **No**: they are visual interpretation of 2019 imagery |
| "Model accuracy is X %" before verified labels exist | **No** |
| "Accuracy against human-verified labels from VHR imagery" (once done) | Yes, stating it is not field-verified |
| "Field-validated accuracy" | Only for the subset actually visited in the field |

---

## 3. Data quality checks

### 3.1 Class balance (candidate pools, after edge erosion and guard buffer)

Pixels are WorldCover cells (≈ 9 m) that meet the candidate rule. Candidates are points sampled at ≥ 200 m spacing (cap 150 per class per split).

| Class | Pool: train | Pool: validation | Pool: test | Candidates (train / val / test) |
|---|---|---|---|---|
| `mining_disturbed` | 86,264 | 26,242 | 35,109 | 150 / 150 / 150 |
| `natural_barren` | 11,826 | 5,152 | 5,972 | 150 / **93** / **105** |
| `tree_cover` | 140,058 | 227,503 | 247,004 | 150 / 150 / 150 |
| `shrub_grass` | 2,671,402 | 958,955 | 1,054,279 | 150 / 150 / 150 |
| `cropland` | 2,702,503 | 533,423 | 573,383 | 150 / 150 / 150 |
| `built_up` | 129,406 | 17,358 | 33,527 | 150 / 143 / 150 |
| `water` | 80,036 | 27,406 | 10,614 | 150 / **67** / **46** |

- **Water / test cannot reach 50** in this AOI at 200 m spacing, even if every candidate is confirmed.
- **Natural barren** needs about half its validation and test candidates to be confirmed. Natural rocky hills are common around Sandur, but many WorldCover "bare" pixels may turn out to be fallow fields or unmapped quarries.
- Pools are very unequal (shrub and cropland are about 200× natural barren). The fixed per-class cap keeps the sample balanced; class weights or per-class metrics will still be needed at training time because the real landscape is not balanced.

### 3.2 Spatial coverage

| Check | Result |
|---|---|
| AOI contains mining | Yes: 50 Maus polygons, 132.4 km², 21 complexes |
| Mining concentration | One complex holds ≈ 40 % of mapped mining area. The area-balanced assignment still achieved 0.60 / 0.20 / 0.20 |
| Sentinel-2 tiles | 43PFS covers almost the whole AOI; 43PGS adds data east of lon ≈ 76.85. Points in the overlap get one observation per date |
| WorldCover tiles | `N15E075` covers lat ≥ 15.0 only. The strip lat 14.98–15.0 needs `N12E075`; until added, it yields no candidates (shown as class 0, never filled in) |
| Transferability | Results apply to the Ballari iron-ore belt only. Other mining regions (coal, limestone, bauxite) need their own samples |

### 3.3 Resolution compatibility

| | Sentinel-2 | WorldCover | Maus polygons |
|---|---|---|---|
| Grid | 10 m (B2, B3, B4, B8), 20 m (SCL), EPSG:32643 | 8.33 × 10⁻⁵ ° (≈ 9.3 × 9.0 m), EPSG:4326 | Vector, digitised at 10 m (2019 mosaic) |

Grids do not align. The pipeline never resamples labels: points are placed at WorldCover pixel centres, 2-pixel class edges are removed, and Sentinel-2 values are read at the point coordinates. Points on narrow features (haul roads, small ponds, single buildings) are still likely to be mixed pixels; verifiers should `reject` those.

### 3.4 Temporal consistency

| Source | Date | Gap to imagery |
|---|---|---|
| Sentinel-2 features | 2021-02-01 to 2021-04-30 | — |
| WorldCover | 2021 (whole year) | Same year; annual class vs. dry-season image |
| Maus polygons | 2019 Sentinel-2 mosaic | **About 2 years older**: misses expansion after 2019 |
| Human verification | Must use imagery from, or as close as possible to, Feb–Apr 2021 | Record actual date per point |

Not mixed: different Sentinel-2 collections or processing baselines (all 05.00), and different years for features.

### 3.5 Missing values

- Sentinel-2 `nodata = 0` → missing, never reflectance 0.
- Fewer than 3 clear observations → all features empty and `feature_status` says why. Rows like this are excluded at `assemble`, and the count is reported.
- No interpolation, gap filling or mean imputation anywhere.

---

## 4. Minimum sample requirement

`validate_training_dataset` requires ≥ 50 samples per class **across the whole dataset**. Then `train_landcover_rf` holds out 20 % of *spatial groups* (not 20 % of samples), with no stratification. Consequences, without changing the code:

- A class with 50 samples can end up with very few, or none, in the test portion. With 21 mine complexes and one holding 40 % of mining area, the test share of `mining_disturbed` depends on which groups are drawn.
- Points close together are not independent. 50 pixels from one small patch carry far less information than 50 points spread out.

Requirement adopted for readiness (`check` step): **≥ 50 human-verified points per class in each of train, validation and test**, at ≥ 200 m spacing, with no spatial group shared between splits. This is stricter than the code's check, and does not change it.

---

## 5. Blockers

| # | Blocker | What clears it | Who |
|---|---|---|---|
| B1 | **No independent labels.** 2,854 candidates exist; 0 verified | Two independent verifiers per point using dated VHR imagery; disagreements resolved or rejected; candidate class hidden while labelling | Team, ideally with a remote-sensing/geology reviewer |
| B2 | **Water test split: only 46 candidates** (< 50 even at 100 % acceptance) | Any of: extend the AOI north-west, where WorldCover shows a large reservoir (759,314 permanent-water pixels, 10.5 % of lon 76.20–76.45, lat 15.20–15.40); lower point spacing for water only (with justification); or accept and report a smaller water test set | Decision needed |
| B3 | **Natural barren validation/test: 93 and 105 candidates** | Verify these first; if under 50 survive, extend the AOI. The same north-west window has 261,501 bare/sparse pixels (3.6 %); check their distance from mining polygons before use | Team |
| B4 | **Dry-season confusion** between natural barren, fallow cropland and mining land with the current single-period features | Measure it once labels exist (confusion between these three classes); if poor, propose a second period (e.g. December 2021) or SWIR bands (B11, B12, already available in the same assets). That is a model change for a later stage | Later stage |
| B5 | **Training function has no validation split** and does not stratify the group split | Use the `split` / `spatial_group` columns from `assemble`; a fixed three-way split needs a later change to `train_landcover_rf` | Later stage |
| B6 | **WorldCover south strip** (lat 14.98–15.0) not covered by tile `N15E075` | Add tile `N12E075` to the pipeline, or trim the AOI to lat ≥ 15.0 | Small change |
| B7 | **CC BY-SA 4.0** on Maus polygons | Any published file containing polygon geometry (e.g. complexes) must use CC BY-SA 4.0 with attribution | Before publishing |
| B8 | **Existing `mine-1` demo AOI has no mining** | Decide whether the demo site should move to the candidate AOI | Product decision |
| B9 | **Field validation** not arranged | Partner (e.g. state mines department or a university) visits a sample of test points | Outreach |

### Credentials

| Needed for | Requirement | Needed now? |
|---|---|---|
| Sentinel-2 (Earth Search), WorldCover (AWS S3), Maus polygon single file (PANGAEA) | None | — |
| Maus all-files ZIP | PANGAEA user account | No (single file is enough) |
| Dynamic World | Google account + Google Cloud project registered for Earth Engine | No (not recommended as labels) |
| Copernicus Data Space downloads | CDSE account; OAuth client ID/secret in `COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET` | No (Earth Search used instead) |
| OSM quarries | None, but the Overpass API is blocked by this environment's proxy; use a Geofabrik extract elsewhere | Optional |

---

## 6. Pipeline run in this audit

| Step | Ran | Result |
|---|---|---|
| `manifest` | Yes | Maus hash verified; 36 scenes recorded, 29 used, baseline 05.00 |
| `candidates` | Yes | 2,854 candidate points; mining-area share 0.60 / 0.20 / 0.20; 480 blocks (246 / 108 / 108, 18 excluded) |
| Independent leakage check (separate script, UTM distances) | Yes | Closest points in different splits: train–validation 978 m, train–test 1,046 m, validation–test 994 m; 0 pairs under 500 m; no mine complex in more than one split. Note: the 200 m spacing rule is per class, so points of *different* classes in one split can be as close as 33 m |
| `features` | On a spread subset of 42 of 2,854 points (`--limit 42`, 5 min 42 s) | 42 / 42 `feature_status = ok`; 12–14 valid observations per point (minimum required: 3). The other 2,812 points have not been run |
| `assemble` | Not meaningful yet | Would exclude all 2,854 rows as unverified |
| `check` | Not meaningful yet | Would report `BLOCKED` |

Model training was **not** run, and no model code was changed.
