# 01 — MVP Scope

The rule for the hackathon is that **a small thing that works beats a big thing that half-works.**

## IN scope

| Area | What we build |
|---|---|
| App shell | One web app: a map, 3 module tabs, and an Overview page |
| User modes | **One toggle** (Public / Technical) on the same pages. Public hides raw numbers and shows plain-language text. Technical shows tables, parameters and downloads. |
| AquaTrace | 1 region. Check each well against drinking-water limits. IDW map for one chosen parameter (e.g. nitrate). |
| MethaneMap | 1 landfill. Show the methane time series for the surrounding satellite pixel(s). Flag unusual values (Isolation Forest or a simple z-score). |
| MineRegen | 1 mine. NDVI on two dates, plus the difference map (loss / gain / no change). |
| Optimisation | ~10 candidate interventions, weight sliders, a budget input, and the chosen set with an explanation. |
| Evidence labels | Every number carries a label: OBSERVED / DERIVED / MODELLED / SYNTHETIC. |
| Data | **Precomputed** for the 3 demo sites and served from files. No live satellite downloads during the demo. |

## OUT of scope (say "future work" if asked)

- Live, automatic data retrieval for any location in India
- PostgreSQL/PostGIS (we use GeoJSON/CSV files instead)
- User accounts and login
- CNN / deep learning
- Kriging (use IDW; mention Kriging as the next step)
- XGBoost/Random Forest for water risk (rule-based limits are exact; ML adds nothing here)
- Lab-report upload with OCR
- Two separate user interfaces

## Why these cuts

| Cut | Reason |
|---|---|
| Live retrieval | Copernicus needs a login, downloads are slow, and a demo can fail on Wi-Fi |
| PostGIS | Extra deployment for 3 sites' worth of data |
| ML for water | Labels would come from the same limits, so the model would only copy a rule |
| Two UIs | Doubles frontend work for no new analysis |

## Definition of "done"

1. A judge can open the deployed link, pick each module and see a real map with real (or clearly labelled synthetic) data.
2. The Optimisation page changes its answer when the budget or weights change.
3. Every result shows its source, date and evidence label.
