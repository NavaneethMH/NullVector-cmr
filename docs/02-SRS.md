# 02 — Software Requirements Specification (SRS)

> **What this document answers:** exactly what the software *shall* do, written as testable requirements. Loosely follows the IEEE 830 structure.

## 1. Introduction

### 1.1 Purpose
This document specifies the functional and non-functional requirements of the TerraSentinel MVP.

### 1.2 Scope
TerraSentinel is a web application with three analysis modules (AquaTrace, MethaneMap, MineRegen), an Overview Dashboard and an Intervention Optimisation Engine. The MVP covers **one precomputed demo site per module**.

### 1.3 Definitions

| Term | Meaning |
|---|---|
| IDW | Inverse Distance Weighting, which estimates a value at a point from nearby measured points |
| NDVI | Normalised Difference Vegetation Index: (NIR − Red)/(NIR + Red), from −1 to +1 |
| XCH4 | Column-averaged methane mixing ratio measured by satellite (ppb) |
| MCDA | Multi-Criteria Decision Analysis, which scores options on several criteria |
| Knapsack | Choosing items to maximise total value under a cost limit |
| Evidence class | OBSERVED, DERIVED, MODELLED or SYNTHETIC |
| BIS IS 10500 | Indian standard for drinking water |

### 1.4 References
- `01-PRD.md`, `08-Backend-API-Specification.md`, `09-AI-ML-Technical-Document.md`
- BIS IS 10500:2012 Drinking Water Specification

## 2. Overall description

### 2.1 Product perspective
A standalone web application. Data is prepared offline by Python scripts and served by a FastAPI backend to a React frontend.

### 2.2 User classes
| Class | Mode | Technical skill |
|---|---|---|
| Public user | Public | None assumed |
| Technical user | Technical | Understands units and basic statistics |

### 2.3 Operating environment
- A modern desktop or mobile browser (Chrome, Firefox, Edge, Safari; latest 2 versions)
- Backend: Python 3.11+ on a Linux host

### 2.4 Constraints
- C1: 24-hour development window, 4 developers
- C2: Free tiers only for hosting and data
- C3: No live satellite downloads during the demo
- C4: Satellite resolution limits what can be claimed (TROPOMI ~5.5 × 7 km)

### 2.5 Assumptions
See PRD §8.

## 3. Functional requirements

### 3.1 General (GEN)
| ID | Requirement | Traces to |
|---|---|---|
| FR-GEN-01 | The system shall provide a Public/Technical mode toggle that is visible on every page. | UR-01 |
| FR-GEN-02 | The system shall remember the selected mode during the browser session. | UR-01 |
| FR-GEN-03 | The system shall display an evidence badge (class, source, date) next to every analytical result. | UR-08 |
| FR-GEN-04 | The system shall show a "Data not available" message instead of a value when data is missing. | UR-09 |
| FR-GEN-05 | The system shall show a visible "SYNTHETIC DATA" banner on any view that uses synthetic data. | UR-08 |
| FR-GEN-06 | Both modes shall give access to all three modules and the optimisation page. | UR-07 |

### 3.2 Overview (OVR)
| ID | Requirement |
|---|---|
| FR-OVR-01 | The overview shall show one summary card per module, each in its own units. |
| FR-OVR-02 | The overview shall not combine module measurements into a single score. |
| FR-OVR-03 | The overview shall list the top 3 interventions from the current optimisation result. |
| FR-OVR-04 | Clicking a card shall open that module. |

### 3.3 AquaTrace (AQ)
| ID | Requirement | Traces to |
|---|---|---|
| FR-AQ-01 | The system shall display all wells for the demo region as map markers. | UR-02 |
| FR-AQ-02 | The system shall compare each available parameter with the BIS IS 10500 limits and classify it as WITHIN, ABOVE_ACCEPTABLE or ABOVE_PERMISSIBLE. | UR-04 |
| FR-AQ-03 | The system shall colour each well by its worst parameter status. | UR-04 |
| FR-AQ-04 | In Technical mode, the system shall show all parameter values with units. | UR-06 |
| FR-AQ-05 | In Public mode, the system shall show a one-sentence plain-language summary per well. | UR-04 |
| FR-AQ-06 | The system shall display an IDW estimate layer for a selected parameter, labelled MODELLED. | — |
| FR-AQ-07 | In Technical mode, the user shall be able to choose the IDW parameter and power (1–3). | UR-06 |
| FR-AQ-08 | The system shall state that nearby well results do not certify a household's water. | UR-08 |
| FR-AQ-09 | *(P2)* Technical users shall be able to upload a CSV in the format of `hackathon/data-formats.md`. | UR-05 |

### 3.4 MethaneMap (MM)
| ID | Requirement |
|---|---|
| FR-MM-01 | The system shall display the landfill location and the outline of the satellite pixel(s) used. |
| FR-MM-02 | The system shall plot the XCH4 time series for the site. |
| FR-MM-03 | The system shall flag unusually high observations and mark them on the chart. |
| FR-MM-04 | The system shall show the number of valid observation days out of the total period. |
| FR-MM-05 | The system shall describe flagged values as "potential anomalies", never as "emissions" or "leaks". |
| FR-MM-06 | In Technical mode, the system shall show the detection method and its parameters. |

### 3.5 MineRegen (MR)
| ID | Requirement |
|---|---|
| FR-MR-01 | The system shall display the mine boundary on the map. |
| FR-MR-02 | The system shall display NDVI images for two dates as map overlays. |
| FR-MR-03 | The system shall display a change map with three classes: Loss, No change, Gain. |
| FR-MR-04 | The system shall report the area (hectares) of each change class inside the boundary. |
| FR-MR-05 | The system shall show both image dates and their cloud cover. |
| FR-MR-06 | The system shall state that vegetation recovery does not prove that soil or water is safe. |

### 3.6 Optimisation (OPT)
| ID | Requirement | Traces to |
|---|---|---|
| FR-OPT-01 | The system shall list all candidate interventions with module, cost and the four ratings. | UR-10 |
| FR-OPT-02 | The user shall be able to set a budget in INR. | — |
| FR-OPT-03 | The user shall be able to set weights for urgency, impact, confidence and feasibility; the system shall normalise them to sum to 1. | — |
| FR-OPT-04 | The system shall select the set of interventions with the highest total score whose total cost does not exceed the budget. | — |
| FR-OPT-05 | The system shall give a one-line reason for each selected and unselected intervention. | — |
| FR-OPT-06 | The system shall show the `basis` of each intervention's cost and ratings. | UR-08 |
| FR-OPT-07 | If no intervention fits the budget, the system shall say so. | UR-09 |

## 4. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Each API response for the demo sites shall return within 2 s on the deployed server (after warm-up). |
| NFR-02 | Performance | The optimisation shall return within 1 s for up to 15 interventions. |
| NFR-03 | Usability | A first-time public user shall reach a module result in 3 clicks or fewer from the overview. |
| NFR-04 | Usability | Public-mode text shall avoid units and technical terms, or explain them. |
| NFR-05 | Accessibility | Colour shall never be the only way of showing status (add a label or icon). Map colour scales shall be colour-blind safe. |
| NFR-06 | Accessibility | Text contrast shall meet WCAG 2.1 AA (4.5:1). |
| NFR-07 | Responsiveness | The UI shall be usable at 375 px width (phone). |
| NFR-08 | Integrity | Every response shall include an `evidence` object. |
| NFR-09 | Integrity | The system shall never return 0 for a missing measurement. |
| NFR-10 | Reliability | The frontend shall show an error message, not a blank page, if the API fails. |
| NFR-11 | Security | The backend shall reject uploads over 5 MB or with columns that are not in the expected schema. |
| NFR-12 | Maintainability | Analysis functions shall be pure Python functions with unit tests (see 11 Test Plan). |

## 5. External interface requirements
- **User interface:** see `10-UI-UX-Specification.md`
- **Software interface:** see `08-Backend-API-Specification.md`
- **Data interfaces:** see `07-Database-Design.md`

## 6. Traceability: user requirements → SRS

| UR | Covered by |
|---|---|
| UR-01 | FR-GEN-01, 02 |
| UR-02 | FR-AQ-01 (map selection), FR-OVR-04 |
| UR-03 | Not in MVP (precomputed data). Future: live retrieval. |
| UR-04 | FR-AQ-02, 03, 05 |
| UR-05 | FR-AQ-09 (P2) |
| UR-06 | FR-AQ-04, 07; FR-MM-06 |
| UR-07 | FR-GEN-06 |
| UR-08 | FR-GEN-03, 05; FR-AQ-08; FR-MR-06; FR-OPT-06 |
| UR-09 | FR-GEN-04; FR-OPT-07 |
| UR-10 | FR-OPT-01 |

**Gap to be honest about:** UR-03 (automatic retrieval) is **not** met by the MVP.
