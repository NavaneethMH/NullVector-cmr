# 01 — Product Requirements Document (PRD)

> **What this document answers:** *What* are we building, *for whom*, and *why*? It does not cover how the system is built (see 03 TRD and 06 Architecture).

| Field | Value |
|---|---|
| Product | TerraSentinel |
| Version | 0.1 (hackathon MVP) |
| Status | Draft, nothing implemented yet |
| Owner | Team NullVector (4 members) |

---

## 1. Problem

Groundwater contamination, landfill methane and mining land damage are monitored by different agencies, with different datasets and different tools. That causes three problems:

1. **Fragmented data.** No single place shows all three for a region.
2. **Monitoring without prioritisation.** Existing tools say *what is wrong* but not *what to fix first* with a limited budget.
3. **Inaccessible to citizens.** Results come as technical tables (mg/L, ppb, NDVI) that residents cannot interpret.

## 2. Product vision

> One platform that shows environmental risks across water, air and land, says how reliable each result is, and helps decide which interventions to fund first.

## 3. Goals and non-goals

### Goals (MVP)
| ID | Goal |
|---|---|
| G1 | Show one working analysis per module on real or clearly labelled synthetic data |
| G2 | Rank and select interventions across all three modules under a budget |
| G3 | Show the source, date, evidence class and limitations for every result |
| G4 | Present the same results in a Public view and a Technical view |

### Non-goals (MVP)
- Nationwide coverage or live retrieval for any location
- Verified emission attribution to a single landfill
- Certifying that a household's water is safe
- User accounts, payments, mobile apps

## 4. Target users (personas)

| Persona | Description | Main need | Mode |
|---|---|---|---|
| **Resident (Asha)** | Lives near a landfill, uses a borewell | "Is there a problem near me, and what should I do?" | Public |
| **Environmental officer (Ravi)** | Works at a municipal body or pollution control board | "Which sites need action first within my budget?" | Technical |
| **Researcher / student (Meera)** | Analyses environmental data | "Show me the raw values, methods and uncertainty; let me export." | Technical |

## 5. User stories

| ID | As a… | I want to… | So that… | Priority |
|---|---|---|---|---|
| US-01 | Resident | pick my area on a map | I don't need to know coordinates | P0 |
| US-02 | Resident | see whether wells near me exceed drinking limits, in plain words | I know whether to get my water tested | P0 |
| US-03 | Resident | see whether methane near a landfill is unusual | I know whether to raise a complaint | P1 |
| US-04 | Resident | see whether green cover around a mine is falling or recovering | I understand the land situation | P1 |
| US-05 | Officer | see a ranked list of interventions across all three areas | I can plan spending | P0 |
| US-06 | Officer | change the budget and priorities and see the plan update | I can test scenarios | P0 |
| US-07 | Researcher | see raw values, units, dates and methods | I can judge reliability | P0 |
| US-08 | Researcher | download results as CSV/GeoJSON | I can reuse them | P1 |
| US-09 | Researcher | upload my own well data | I can analyse my region | P2 |
| US-10 | Any user | see clearly when data is missing or synthetic | I am not misled | P0 |

P0 = must have for the demo, P1 = should have, P2 = after the hackathon.

## 6. Features

| Feature | Description | Priority |
|---|---|---|
| Mode toggle | Switch between Public and Technical views | P0 |
| Overview dashboard | One summary card per module plus the top interventions | P0 |
| AquaTrace | Well map, limit checks, IDW estimate map | P0 |
| MineRegen | NDVI before/after and change map with area statistics | P0 |
| MethaneMap | Methane time series with flagged unusual days | P1 (P0 if the data check passes) |
| Optimisation | Weight sliders, budget input, selected set with reasons | P0 |
| Evidence badges | OBSERVED / DERIVED / MODELLED / SYNTHETIC on every result | P0 |
| Export | CSV/GeoJSON download | P1 |
| Upload | Technical users upload well CSVs | P2 |

## 7. Success metrics

For the hackathon (measurable at demo time):
- All P0 features work on the deployed link.
- The optimisation result changes correctly when the budget or weights change.
- 100% of displayed numbers carry an evidence badge.
- The demo runs in under 4 minutes without errors.

After the hackathon (to validate the product):
- At least one environmental officer or researcher reviews it and confirms the prioritisation output is useful.

## 8. Assumptions

| ID | Assumption | Risk if wrong |
|---|---|---|
| A1 | Usable groundwater data exists for at least one region | Use synthetic data and label it |
| A2 | Sentinel-2 has cloud-free images of the mine on two dates | Use Landsat |
| A3 | TROPOMI has enough valid days over the landfill | MethaneMap becomes P1 and is shown honestly |
| A4 | Officers accept estimated costs as a starting point | The optimisation is seen as arbitrary |

## 9. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Scope too large for 24 h | High | High | MVP cuts in `hackathon/mvp-scope.md` |
| Methane signal not visible | Medium–High | Medium | Check in the first 2 hours; honest labelling |
| Judges question made-up costs | High | High | Show the `basis` column; make weights user-controlled |
| Deployment fails during demo | Medium | High | Recorded backup video; local build |

## 10. Open questions
1. Which mine and groundwater region will we use?
2. Is Google Earth Engine access available to the team? (It would make data extraction much faster.)
3. Does the hackathon require a specific deployment or tech stack?
