# TerraSentinel - 3-Minute Judge Demo Script

> Setup: backend on :8000, frontend on :5173, demo data seeded. Everything works offline.

## 0:00 - Command Center (30 s)
Open `http://localhost:5173`.
- "TerraSentinel unifies three environmental domains on one geospatial intelligence core:
  landfill methane, groundwater security and mine restoration."
- Point at the metric row: **28 monitored sites**, overall risk index, high/critical count,
  active recommendations.
- Filter the map by module and severity; note each marker's ring colour is the model risk level.
- "Every observation is labelled - this amber 'Sim' badge means synthetic demo data; site names
  reference real places but no value is claimed as a real measurement."

## 0:30 - Threat + Evidence (45 s)
Click **MethaneMap** in the sidebar.
- "Deonar landfill is flagged high risk." Click a row -> detail dialog opens with CH4 history
  and assessment history.
- Press **Run AI analysis**. Show the score ring, confidence bar and top contributing factors.
- "Notice the limitation note: satellite methane instruments can't resolve a single landfill
  plume, so this is investigation priority, not an emission rate."

## 1:15 - Cross-module triage (30 s)
Open **Sentinel AI**.
- Click the suggested query *"Which monitored location needs attention first?"*
- Show the answer, the tool-call chip (`top_risk_sites`), evidence and limitations.
- Ask: *"What interventions can be implemented within a budget of 5 lakh?"* -> grounded, cited plan.

## 1:45 - Intervention Optimizer (45 s)
Open **Intervention Optimizer**.
- "An authority has limited budget. OR-Tools maximises estimated benefit under the constraint."
- Drag the **budget slider** from ~₹10L to ₹50L: the selected plan and expected benefit update live.
- Open the **What-if Simulator** tab, raise the methane weight, simulate: before/after comparison.

## 2:30 - Report (30 s) + close
Open **Reports & Analytics**.
- Generate an HTML report (and a CSV export).
- "Every report carries the executive summary, the site table, data sources and limitations -
  a complete decision trail, not just charts."

Close: "Detect, predict, protect, restore - one platform, honest about what its data can and
cannot prove."

## Backup talking points
- **Data Sources** page: NASA/Copernicus/CGWB/India-WRIS catalogue with licences and status.
- **Settings**: model registry with live metrics and system health.
- **AquaTrace**: interpolation heat surface + exceedance flags.
- **MineRegen**: NDVI trend + explainable restoration-priority factors.
- Architecture: FastAPI + PostgreSQL/PostGIS + React/TS; 67 automated tests (54 backend, 13 frontend).
