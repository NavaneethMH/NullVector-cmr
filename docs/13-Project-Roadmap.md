# 13 — Project Roadmap

> **What this document answers:** what happens when, from the hackathon to a real pilot. The later phases are **plans, not commitments**. They depend on the hackathon result, the team's availability and a partner organisation.

## Overview

```mermaid
gantt
    dateFormat  YYYY-MM-DD
    axisFormat  %b
    title TerraSentinel roadmap (indicative)
    section Phase 0
    Pre-hackathon prep          :p0, 2026-12-14, 7d
    section Phase 1
    Hackathon MVP (24 h)        :milestone, m1, after p0, 1d
    section Phase 2
    Clean-up & validation       :p2, after m1, 30d
    section Phase 3
    Pilot with one partner      :p3, after p2, 60d
    section Phase 4
    Scale-up                    :p4, after p3, 90d
```
The dates are placeholders. Set them once the hackathon date is confirmed.

---

## Phase 0 — Before the hackathon (about 1 week)

**Goal:** remove every data risk *before* the clock starts.

| Task | Owner | Done when |
|---|---|---|
| Choose and verify the 3 demo sites (coordinates, boundaries) | M3, M4 | Coordinates in `sites.json`, sources noted |
| Methane data check: valid days over the landfill | M3 | Count recorded; go/no-go decision made |
| Download Sentinel-2 for 2 dates and compute NDVI once | M4 | `ndvi_before.png` / `ndvi_after.png` exist |
| Get groundwater data (or decide on synthetic) | M3 | `wells.csv` exists |
| Draft `interventions.csv` with a `basis` for each row | M4 | 8–12 rows |
| Agree on the API spec (doc 08) | All | Signed off in the team chat |
| Set up repo skeletons (frontend + backend + mocks) | M1, M2 | Both run locally |
| Create Vercel and Render accounts; test deploy "hello world" | M2 | Live URLs work |

> If the hackathon rules forbid pre-built code, do only the data research and planning in Phase 0. **Check the rules.**

## Phase 1 — Hackathon (24 hours)

Hour-by-hour plan: `hackathon/team-tasks.md`. Demo: `hackathon/demo-script.md`.

**Milestones**
| Hour | Milestone |
|---|---|
| 1 | API spec frozen |
| 3 | Real vs synthetic decided for each module |
| 4 | Frontend running on mocks; backend `/api/sites` live |
| 12 | Frontend connected to the real backend |
| 16 | Deployed |
| 20 | Feature freeze |
| 22 | Demo rehearsed twice; backup video recorded |

## Phase 2 — Clean-up and validation (about 1 month)

**Goal:** turn the demo into something whose numbers you can defend.

| Item | Why |
|---|---|
| Replace any synthetic data with real data | Credibility |
| Validate the NDVI change map against high-resolution imagery | Measure how often it is right |
| Report IDW leave-one-out error; try Kriging | Show uncertainty on the water map |
| Interview 3–5 officers/researchers about the optimisation (BMC H1, H2) | Test whether anyone needs it |
| Add CSV upload for technical users (FR-AQ-09) | Complete UR-05 |
| Write unit tests to cover all analysis functions | Safe to change the code |

**Exit criteria:** at least one external expert has reviewed the outputs and their feedback is written down.

## Phase 3 — Pilot (about 2 months)

**Goal:** one real user, one real region.

| Item | Notes |
|---|---|
| Partner: a municipal body, pollution control board, NGO or university | Needed for real cost and priority data |
| Move from files to PostgreSQL + PostGIS (doc 07, Part B) | Needed once there are many sites |
| Automated data ingestion (STAC / Earth Engine) for the pilot region | Addresses UR-03 (automatic retrieval) |
| Field verification: lab tests at a few wells flagged by the system | The first real accuracy evidence |
| Use the partner's real intervention costs in the optimiser | Removes the biggest weakness |

### Proposed Phase 3 Extensions (Unvalidated Scope)
- **Pilot Authentication:** Role-based accounts (`Citizen`, `Researcher`, `Environmental Agency`, `Administrator`), kept separate from the Public/Technical display-mode toggle.
- **TerraScan (Initial):** Photo upload/capture, GPS/EXIF extraction with mandatory user location confirmation, initial image-based environmental screening, location-based environmental data retrieval, and evidence-aware report generation. *(Note: photographs cannot measure methane or groundwater chemistry.)*
- **Budget Analysis:** Detailed cost breakdowns, module-wise allocations, and budget utilisation views.
- **3D GIS (Prototype):** Basic 3D terrain, satellite overlays, and boundary visualisation.

**Exit criteria:** the partner has used the prioritisation output in at least one real planning discussion.

## Phase 4 — Scale-up (3+ months, only if the pilot succeeds)

- More regions; scheduled processing jobs
- Land-cover classification (Random Forest, later CNN)
- Higher-resolution methane data sources, if accessible
- User accounts for agencies; saved scenarios
- Revisit the business model with pilot evidence (doc 04)

### Proposed Phase 4 Extensions (Unvalidated Scope)
- **Full Role-Based Accounts:** Complete multi-tenant agency/researcher/citizen workflows.
- **TerraScan (Advanced):** Expanded image-screening models with strict evidence-class labelling.
- **Expanded 3D GIS:** Interactive 3D spatial visualisation across multiple regions.
- **Motion UI & Advanced Web Experiences:** Framer Motion micro-interactions, transitions, scroll-driven storytelling, and selective WebGL/Three.js graphics.
- **Live Intelligence & Saved Scenarios:** Scheduled data refresh, WebSocket processing updates, and saved budget/intervention scenarios.

## Decision points (where to stop or change direction)

| When | Question | If "no" |
|---|---|---|
| End of Phase 0 | Is the TROPOMI signal usable for the landfill? | Show MethaneMap as regional context only, or choose a bigger site |
| End of Phase 2 | Do officers actually want cross-domain prioritisation? | Narrow to the single strongest module (likely MineRegen) |
| End of Phase 3 | Did the partner use the output? | Stop, or pivot to a research tool |
