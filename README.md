# TerraSentinel

An environmental risk platform with three modules and one shared prioritisation engine.

| Module | What it looks at | Main method (MVP) |
|---|---|---|
| AquaTrace | Groundwater quality | Drinking-water limit checks + IDW interpolation |
| MethaneMap | Methane over a landfill area | Satellite trend + anomaly screening |
| MineRegen | Vegetation loss/recovery at a mine | NDVI change between two dates |
| Optimisation Engine | Which intervention to fund first | Weighted scoring + budget knapsack |

> **Status:** Planning stage. Nothing below is implemented yet.

## Documents

### Formal project documents
| # | Document | Answers |
|---|---|---|
| 01 | [Product Requirements (PRD)](docs/01-PRD.md) | What and for whom? |
| 02 | [Software Requirements Specification (SRS)](docs/02-SRS.md) | Exactly what must the software do? |
| 03 | [Technical Requirements (TRD)](docs/03-TRD.md) | Which technologies, and why? |
| 04 | [Business Model Canvas](docs/04-Business-Model-Canvas.md) | Who would pay, and why? |
| 05 | [Application Flow](docs/05-Application-Flow.md) | Which screens, in what order? |
| 06 | [System Architecture](docs/06-System-Architecture.md) | What are the parts and how do they connect? |
| 07 | [Database Design](docs/07-Database-Design.md) | How is data stored (MVP files + future PostGIS)? |
| 08 | [Backend API Specification](docs/08-Backend-API-Specification.md) | Every endpoint, input and output |
| 09 | [AI/ML Technical Document](docs/09-AI-ML-Technical-Document.md) | Which methods, how validated, what limits |
| 10 | [UI/UX Specification](docs/10-UI-UX-Specification.md) | How it looks and reads |
| 11 | [Test Plan & Test Cases](docs/11-Test-Plan-and-Test-Cases.md) | How we know it works |
| 12 | [Deployment & Configuration Guide](docs/12-Deployment-and-Configuration-Guide.md) | How to run and deploy it |
| 13 | [Project Roadmap](docs/13-Project-Roadmap.md) | What happens when |

### Hackathon working notes
| Document | Use |
|---|---|
| [MVP Scope](docs/hackathon/mvp-scope.md) | What's in and out, read first |
| [Data Sources](docs/hackathon/data-sources.md) | What to verify in the first 2 hours |
| [Data File Formats](docs/hackathon/data-formats.md) | Exact CSV columns (single source of truth) |
| [Optimisation Engine](docs/hackathon/optimisation-engine.md) | Beginner explanation + code |
| [Team Tasks](docs/hackathon/team-tasks.md) | Hour-by-hour plan |
| [Demo Script](docs/hackathon/demo-script.md) | 4-minute demo + judge Q&A |

## Planned folder layout

```
NullVector-cmr/
├── frontend/        React + TypeScript + Leaflet
├── backend/         FastAPI app
│   ├── app/
│   │   ├── main.py
│   │   ├── routes/      one file per module
│   │   └── analysis/    pure Python analysis functions
│   └── data/            precomputed + sample data files
└── docs/
```
