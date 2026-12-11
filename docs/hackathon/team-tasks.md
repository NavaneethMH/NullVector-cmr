# 06 — Team Tasks & Timeline (24-hour version)

## Who does what

| Member | Owns | First deliverable |
|---|---|---|
| M1 — Frontend | React app, map, 3 tabs, Overview, Public/Technical toggle | App running on **mock JSON** by hour 4 |
| M2 — Backend | FastAPI routes from `../08-Backend-API-Specification.md`, serving files from `backend/data/` | `/api/sites` + one module route working by hour 4 |
| M3 — Water + Methane | `wells.csv`, limit checks, IDW; `methane_series.csv`, anomaly flags | Real or synthetic `wells.csv` by hour 3 |
| M4 — Mine + Optimisation + Deploy | NDVI rasters/PNGs, change map; `interventions.csv`, allocate function; deployment | Two Sentinel-2 images found by hour 3 |

## Timeline

| Hours | Everyone | Goal |
|---|---|---|
| 0–1 | Together | Read `mvp-scope.md`, agree on `../08-Backend-API-Specification.md`, create folders |
| 1–3 | Split | Data checks from `data-sources.md`. **Decide real vs synthetic for each module by hour 3.** |
| 3–10 | Split | Build each part. The frontend uses mocks. |
| 10–12 | Together | Connect frontend to real backend |
| 12–16 | Split | Optimisation page, Overview, evidence labels everywhere |
| 16–19 | M4 + M2 | Deploy. Test the deployed link on a phone. |
| 19–22 | Together | Fix bugs. Freeze features at hour 20. |
| 22–24 | Presenter + 1 | Rehearse `demo-script.md` twice. Record a backup screen video. |

## Rules

1. Nobody renames an API field without telling everyone.
2. Commit small and often. One branch per member, merged into `main` by M2.
3. If something is blocked for more than 45 minutes, switch to the fallback (synthetic data, a simpler method) and move on.
4. No new features after hour 20.
