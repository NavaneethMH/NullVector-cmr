# TerraSentinel — Implementation Status

Written from the code and from test runs on 11 December 2026, not from earlier plans.
Branch `claude/funny-bohr-gu65zc`, merging into `main` through pull request #1.
Live copy: https://terrasentinel-zeta.vercel.app (API: https://terrasentinel-api.vercel.app).

Status words: **Done** (works and is tested), **Partial** (works, with a stated gap),
**Blocked** (cannot be finished without something named), **Not started**.

## P1 / P6 — Real data, ingestion and live updates

| Item | Status | Notes |
|---|---|---|
| Sentinel-2 vegetation series, real mine near Ballari (Maus et al. 2022 #5748) | **Done** | 468 passes Jan 2017 – 1 Dec 2026 (307 clear), Earth Search, no key. `scripts/live_data/fetch_mine_ndvi.py` |
| Sentinel-5P methane series, Mittaganahalli landfill | **Done** | 2,760 days, 2019-01-01 – 2026-12-08, Planetary Computer, no key. Over the landfill only 240 days pass the quality check; regional ring 578 |
| Refresh jobs do real work | **Done** | `app/ingestion/runner.py`. `INGESTION_RUNNER=github` starts the refresh workflow and waits for its signed report; `=local` runs the scripts on the server; unset marks the job FAILED and says why. Retries up to `max_retries`. A job is COMPLETED only when the work succeeds |
| Scheduler | **Done** | `.github/workflows/refresh-satellite-data.yml`, Mondays 03:17 UTC. Runs only from the default branch, so it starts after the merge |
| Job progress in the browser | **Partial** | Updates over the WebSocket where it runs; on Vercel (no WebSocket) the list re-checks every 15 s while a job runs. Polling is not covered by an automated test |
| Groundwater (CGWB / India-WRIS) | **Blocked** | No free API with repeated, current well data was reachable. AquaTrace accepts real lab or CGWB files by upload instead |
| Copernicus Data Space downloads | **Not needed so far** | Both live series use keyless sources. `setup_keys.py` remains for Copernicus-only products |

## P2 — Models

| Model | Status | Evidence |
|---|---|---|
| Vegetation forecast (mine) | **Done, shown** | Test year 2026: off by ±0.058 NDVI against ±0.061 for "same month last year" (5 % better). Chosen on validation before the test |
| Methane forecast (regional level) | **Trained, withheld** | Test year: ±17.1 ppb against ±11.3 for the baseline (51 % worse). The gate shows a forecast only if it beats the baseline, so none is shown |
| Methane anomalies: rolling z-score | **Done** | Kept as the method in the app. On the real landfill excess: 3 of 238 days flagged, all in winter |
| Methane anomalies: Isolation Forest | **Evaluated, not used** | Flags 3 days; agrees with the z-score on 2. No verified emission events exist, so precision/recall cannot be measured. `data/live/methane_anomaly_comparison.json` |
| MineRegen land-cover Random Forest | **Blocked** | 0 of 2,854 points have human-verified labels. The labelling tool (`/mineregen/labelling`) and the training gate are built; training is refused until 50 agreed points per class in each split |
| AquaTrace contamination classifier | **Blocked** | No labelled, independent groundwater data. BIS rules and IDW remain the methods |
| Model registry API | **Not started** | `app/ml/registry.py` is still a hard-coded list and no route serves it. Forecast files record model, data dates and test scores |

## P3 — Regions

| Item | Status | Notes |
|---|---|---|
| Module pages use the chosen site | **Done** | AquaTrace, MethaneMap, MineRegen. Checked with a one-off browser script (13 checks), not part of the committed suite |
| Overview uses the chosen sites | **Done** | `/api/dashboard/overview?aquatrace=&methanemap=&mineregen=`; a site from another module is refused |
| Demo `mine-1` box | **Known issue** | It sits on Ballari city, not a mine. The real mine is shown on MineRegen's live panel and Trends |

## P4 — TerraScan

| Item | Status | Notes |
|---|---|---|
| Upload checks, EXIF GPS, location confirmation, nearest site | **Done** | Warns when the photo's GPS is more than 1 km from the typed location |
| Photo storage | **Built, blocked on keys** | Private Supabase Storage bucket under the owner's id. Needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`. Until then the result says the photo was not kept |
| Saved submissions, owner-only access | **Done** | Table `terrascan_submission` (migration 004); someone else's record looks missing |
| Misleading "storage ready" flag | **Removed** | |
| Automated image analysis | **None claimed** | Every indicator says "Needs a person to look" |

## P5 — Database, sign-in, security

| Item | Status | Notes |
|---|---|---|
| PostgreSQL + PostGIS on Neon, migrations 001–004 | **Done** | Created at startup when `RUN_MIGRATIONS_ON_START=1` |
| Supabase sign-in (HS256 and ES256/RS256 tokens) | **Built, blocked on keys** | Needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (website) and `SUPABASE_URL` (API) |
| Roles | **Done** | Agency/admin only from `app_metadata`; signup offers citizen/researcher. Refreshes and labels need researcher or above |
| Saved scenarios per owner | **Done** | Filtered by owner; refused on read-only copies |
| Public copy is read-only until sign-in exists | **Done** | `PUBLIC_READ_ONLY=1` |

## P7 — Optimisation

| Item | Status | Notes |
|---|---|---|
| MCDA + 0/1 knapsack | **Done** | Exact; checked against brute force on 25 random cases. Was exponential (30 fixes would hang); now milliseconds |
| Cost as a constraint only, weights normalised, reasons shown | **Done** | |

## Tests (run on 11 December 2026)

- Backend: `pytest -q` → **114 passed**
- Frontend: `npm run build` → passed
- Browser walkthrough as a new user (`frontend/e2e`): **26 of 26 passed** locally and against the live site

See `VALIDATION-REPORT.md` for what each test covers and which outside services were mocked.

## What you need to do

1. Merge pull request #1 into `main` (starts the weekly refresh; keeps the live site on this code).
2. Add the Supabase keys listed above in Vercel; then remove `PUBLIC_READ_ONLY`.
3. For the "Request refresh" button on Vercel: set `INGESTION_RUNNER=github`, `GITHUB_DISPATCH_TOKEN` (a token that can start workflows) and `INGESTION_CALLBACK_SECRET` in Vercel; the same secret as a GitHub Actions secret, and `TERRASENTINEL_API_URL` as a GitHub Actions variable.
4. Have two people label MineRegen points in `/mineregen/labelling`.
