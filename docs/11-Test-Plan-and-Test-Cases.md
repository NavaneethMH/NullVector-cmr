# 11 — Test Plan and Test Cases

> **What this document answers:** what we test, how, and what "pass" means. Test case IDs link back to SRS requirements (02).

## 1. Test strategy

| Level | What | Tool | Who | When |
|---|---|---|---|---|
| Unit | Analysis functions (limits, IDW, z-score, NDVI stats, optimiser) | pytest | M3, M4 | While writing each function |
| API | Every endpoint: status codes, fields, errors | pytest + FastAPI `TestClient` | M2 | After each route |
| UI (manual) | Screens, mode toggle, states | Checklist below | M1 | Hours 12–20 |
| End-to-end | The full demo script on the deployed site | Manual | Everyone | Hours 19–22 |
| Cross-device | Phone + laptop, 2 browsers | Manual | M1 | Hour 20 |

**Entry criteria:** the code is merged into `main`.
**Exit criteria (demo-ready):** all P0 test cases pass; no open bug that breaks the demo path.

Run all backend tests with:
```bash
cd backend && pytest -q
```

## 2. Unit test cases

### 2.1 Water limits (`analysis/water_limits.py`)
| ID | Input | Expected | Req |
|---|---|---|---|
| UT-WL-01 | nitrate = 30 | `WITHIN` | FR-AQ-02 |
| UT-WL-02 | nitrate = 45 (exactly at the limit) | `WITHIN` (the limit is "not more than") | FR-AQ-02 |
| UT-WL-03 | nitrate = 52 | `ABOVE_PERMISSIBLE` | FR-AQ-02 |
| UT-WL-04 | tds = 820 | `ABOVE_ACCEPTABLE` | FR-AQ-02 |
| UT-WL-05 | fluoride = 1.2 | `ABOVE_ACCEPTABLE` | FR-AQ-02 |
| UT-WL-06 | pH = 6.0 | `ABOVE_PERMISSIBLE` (outside range) | FR-AQ-02 |
| UT-WL-07 | arsenic = None | `NOT_MEASURED` (not `WITHIN`) | NFR-09 |
| UT-WL-08 | well with tds above acceptable and nitrate above permissible | `worst_status = ABOVE_PERMISSIBLE` | FR-AQ-03 |

### 2.2 IDW (`analysis/idw.py`)
| ID | Input | Expected |
|---|---|---|
| UT-IDW-01 | Point exactly on a well with value 10 | 10 |
| UT-IDW-02 | Two wells (values 10 and 20), point exactly halfway | 15 (±0.001; use `pytest.approx`, floats are not exact) |
| UT-IDW-03 | All wells have value 7 | 7 everywhere |
| UT-IDW-04 | Result always between min and max of the well values | True for 100 random points |
| UT-IDW-05 | Fewer than 5 wells | Raises an error → API returns 400 |

### 2.3 Methane anomaly (`analysis/methane_anomaly.py`)
| ID | Input | Expected |
|---|---|---|
| UT-MA-01 | Constant series of 1900 ppb | No anomalies (and no division-by-zero crash) |
| UT-MA-02 | Normal noise + one value 5 standard deviations higher | That one point flagged |
| UT-MA-03 | Fewer than 10 points in the window | No flags for those points |
| UT-MA-04 | 15 valid days | `sufficient_data = false` |

### 2.4 NDVI statistics (`analysis/ndvi_stats.py`)
| ID | Input | Expected |
|---|---|---|
| UT-ND-01 | NIR = 0.5, Red = 0.1 | NDVI = 0.667 (±0.001) |
| UT-ND-02 | NIR = Red = 0 | No crash; result NaN, excluded from statistics |
| UT-ND-03 | 100 pixels of 10 m all with ΔNDVI = −0.5 | loss_ha = 1.0 |
| UT-ND-04 | ΔNDVI = −0.2 exactly | No change (the boundary is not loss) |

### 2.5 Optimiser (`analysis/optimiser.py`)
| ID | Input | Expected | Req |
|---|---|---|---|
| UT-OP-01 | Items A(50k), B(200k), C(1.5M); budget 300k; default weights | Selected = {A, B} | FR-OPT-04 |
| UT-OP-02 | Budget smaller than the cheapest item | Selected empty; a message is returned | FR-OPT-07 |
| UT-OP-03 | Budget ≥ total cost of everything | All selected | FR-OPT-04 |
| UT-OP-04 | Weights (3,3,2,2) | Normalised to (0.3, 0.3, 0.2, 0.2) | FR-OPT-03 |
| UT-OP-05 | All weights 0 | Error | FR-OPT-03 |
| UT-OP-06 | Any result | total_cost ≤ budget | FR-OPT-04 |
| UT-OP-07 | Compare with OR-Tools (if used) on 10 random cases | Same total score | — |
| UT-OP-08 | Every selected and unselected item | Has a non-empty `reason` | FR-OPT-05 |

## 3. API test cases

| ID | Request | Expected |
|---|---|---|
| AT-01 | `GET /api/health` | 200, `status = ok` |
| AT-02 | `GET /api/sites` | 200, 3 sites, each with `id`, `module`, `lat`, `lon` |
| AT-03 | `GET /api/aquatrace/wells?site=aqua-1` | 200; each well has `flags` and `worst_status`; `evidence` present |
| AT-04 | `GET /api/aquatrace/wells?site=nope` | 404 |
| AT-05 | `GET /api/aquatrace/idw?site=aqua-1&parameter=xyz` | 400 |
| AT-06 | `GET /api/aquatrace/idw?site=aqua-1&parameter=nitrate&power=9` | 422 (out of range) |
| AT-07 | `GET /api/methanemap/series?site=methane-1` | 200; `valid_days` equals the number of series rows |
| AT-08 | `GET /api/mineregen/change?site=mine-1` | 200; each image URL returns 200 and an image |
| AT-09 | `POST /api/optimisation/allocate` with a valid body | 200; `total_cost ≤ budget` |
| AT-10 | `POST /api/optimisation/allocate` with `budget = -1` | 422 |
| AT-11 | Every analytical endpoint | Response contains `evidence.class` in the allowed set (NFR-08) |
| AT-12 | Every analytical endpoint | Response time < 2 s on the deployed server, after warm-up (NFR-01) |
| AT-13 | Request from a non-allowed origin | Blocked by CORS |

## 4. UI test cases (manual)

| ID | Steps | Expected | Req |
|---|---|---|---|
| UI-01 | Open the site fresh | Welcome screen with two mode buttons | FR-GEN-01 |
| UI-02 | Choose Public → open AquaTrace | No raw units visible; summary sentences shown | NFR-04 |
| UI-03 | Switch to Technical on the same page | Table and units appear; the page doesn't reload or reset the map | FR-GEN-01 |
| UI-04 | Reload the page | The mode is remembered | FR-GEN-02 |
| UI-05 | Tap a well marked above-permissible | Chip with ✕ icon *and* text, not just colour | NFR-05 |
| UI-06 | Open MineRegen and switch layers | Each overlay lines up with the boundary | FR-MR-02/03 |
| UI-07 | Change the budget on Optimise | List updates within 1 s; budget bar correct | FR-OPT-02 |
| UI-08 | Stop the backend, then open any module | Error message + Retry; no blank page | NFR-10 |
| UI-09 | Open a module using synthetic data | Yellow synthetic banner visible | FR-GEN-05 |
| UI-10 | Use the site at 375 px width | All screens usable; bottom sheet works | NFR-07 |
| UI-11 | Navigate everything with the keyboard only | All controls reachable; focus visible | §10 of UI/UX |
| UI-12 | From the Overview, reach any module result | ≤ 3 clicks | NFR-03 |
| UI-13 | Search the Public text for "safe", "leak", "emission" | Only used in the allowed ways (see UI/UX §7) | FR-MM-05 |

## 5. End-to-end demo test
Run `hackathon/demo-script.md` from start to finish on the **deployed** link, on the laptop you will present from.
- [ ] Completed in under 4 minutes
- [ ] No errors or blank screens
- [ ] Repeated once on a phone over mobile data

## 6. Bug reporting
Log each bug as a GitHub issue with: steps to reproduce, expected vs actual, a screenshot, and a severity (Blocker / Major / Minor). Only Blockers get fixed after hour 20.
