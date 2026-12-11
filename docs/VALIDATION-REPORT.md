# TerraSentinel — Validation Report

What was tested on 11 December 2026, how, and against what. "Mocked" means a fake stands in for an
outside service; everything else ran for real.

## 1. Test runs

| Suite | Command | Result |
|---|---|---|
| Backend unit and API | `cd backend && pytest -q` | 114 passed |
| Frontend type check and build | `cd frontend && npm run build` | passed |
| Browser, as a new user | `cd frontend && node --test e2e/*.test.mjs` (local build, API with `PUBLIC_READ_ONLY=1`, SQLite) | 26 of 26 passed |
| Browser, against the live site | `E2E_URL=https://terrasentinel-zeta.vercel.app node --test e2e/*.test.mjs` | 26 of 26 passed |

**Incident during this round:** the first deploy of these changes failed to start (all API requests
returned errors for about 10 minutes) because `requests` was imported but not listed in
`requirements.txt`; locally it was installed through other tools. Fixed, and `test_dependencies.py`
now fails whenever the app imports an undeclared package.

## 2. What the tests cover

| Area | Tests | Real or mocked |
|---|---|---|
| Refresh jobs never fake COMPLETED; retries; signed reports; citizens refused | `test_ingestion_runner.py` (6) | Local runner runs real subprocesses; GitHub API mocked |
| Read-only public copy | `test_read_only.py` | Real |
| Sign-in: expired, forged and HS256/ES256 tokens; roles | `test_auth.py` | ES256 public keys from a fake key set (no Supabase project) |
| MineRegen labelling: blind points, one label per person, two-person agreement, training gate | `test_labelling.py` (5) | Real (SQLite) |
| TerraScan storage, records, owner-only access, photo links | `test_terrascan_storage.py` (5) | Supabase Storage mocked |
| AquaTrace uploads: partial lab files, text in number columns | `test_upload_messages.py` (4), browser | Real |
| Overview follows chosen sites; cross-module sites refused | `test_overview_regions.py` (3) | Real |
| Optimiser: exactness vs brute force (25 cases), zero budget, scale (30 fixes) | `test_optimiser_edges.py` (30) | Real |
| Forecast freshness and the forecast gate | `test_forecasts.py`, `test_forecast_gate.py` | Real |
| Every page as a new user, including phone size | `frontend/e2e` (26) | Real browser, local API |

Two tests were written after the code they cover, so they were never seen failing:
the TerraScan photo-link test and the Optimise negative-budget test.

## 3. Real data

| Series | Source | Coverage | Checks |
|---|---|---|---|
| Mine vegetation (NDVI) | Sentinel-2 L2A, Earth Search | 468 passes, Jan 2017 – 1 Dec 2026; 307 with ≥ 60 % of the 45 km² mine clear | Clear area matched the outline (42.6 of 45 km²). Found and fixed a double-applied 2022 brightness offset in Earth Search's older collection: same-date values now match exactly across collections |
| Landfill methane | Sentinel-5P L2 CH4 OFFL, Planetary Computer | 2,760 days, 2019-01-01 – 2026-12-08 | Quality ≥ 0.5. Landfill pixels usable on 240 days, regional ring on 578. No duplicate days |
| Groundwater | — | — | No current public source reachable; demo wells are synthetic and labelled so |

## 4. Forecasts

The latest 12 months are the test set. They are never used for training or for choosing a model.
Validation: forecasts 1–6 months ahead from each of the 24 months before the test window.

| Series | Chosen model | Validation error | Test error | "Same month last year" | Shown? |
|---|---|---|---|---|---|
| Mine NDVI | Trend + seasonal regression | 0.028 | 0.058 | 0.061 | Yes (beats the baseline by 5 %) |
| Regional methane (ppb) | Trend + seasonal regression | 10.3 | 17.1 | 11.3 | **No**: worse than the baseline |

On the mine's test year, "average for that calendar month" did best (0.039), but the forecast keeps the model chosen before the test, so the test stays a fair check. Full tables: `FORECAST-REPORT.md`.

## 5. Methane anomaly detection

No verified emission events exist for the landfill, so precision, recall and F1 **cannot be measured**.
Checks that were possible, on the landfill's excess over the 20–80 km ring (238 days):

- Rolling z-score (60 calendar days, z > 2.5): 3 days flagged, all in winter, when most clear days occur.
- Isolation Forest at the same flag rate: 3 days; 2 in common with the z-score.
- Flagged days had a median of 1 landfill pixel, against 2 on all days: flags rest on the thinnest data.

Conclusion: neither method's flags can be called emission events. The z-score stays in the app with
that caution; Isolation Forest is not used.

## 6. MineRegen land-cover model

Not trained. 0 of 2,854 candidate points have human-verified labels (`MINEREGEN-DATASET-READINESS.md`).
No accuracy is reported. The labelling tool and the readiness gate (50 agreed points per class in each
of train, validation and test) are in place and tested.

## 7. Not tested

- Real Supabase sign-in, storage and signed photo links (no project keys here).
- The GitHub-runner path end to end (needs the token and the merge to `main`).
- Real phones, real GPUs (3D map), and screen readers.
- Field validation of any result.
