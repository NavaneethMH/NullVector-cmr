# TerraSentinel

An environmental risk platform with three modules and one shared prioritisation engine.

| Module | What it looks at | Main method (MVP) |
|---|---|---|
| AquaTrace | Groundwater quality | Drinking-water limit checks + IDW interpolation |
| MethaneMap | Methane over a landfill area | Satellite trend + anomaly screening |
| MineRegen | Vegetation loss/recovery at a mine | NDVI change between two dates |
| Optimisation Engine | Which intervention to fund first | Weighted scoring + budget knapsack |

> **Status:** Planning stage. Nothing below is implemented yet.

## Documents (read in this order)

| # | Document | Who must read it |
|---|---|---|
| 1 | [MVP Scope](docs/01-mvp-scope.md) | Everyone, first |
| 2 | [API Contract](docs/02-api-contract.md) | Frontend + backend (agree on it in hour 1) |
| 3 | [Data Sources](docs/03-data-sources.md) | Data/analysis members |
| 4 | [Data File Formats](docs/04-data-formats.md) | Backend + analysis members |
| 5 | [Optimisation Engine](docs/05-optimisation-engine.md) | Member 4 |
| 6 | [Team Tasks & Timeline](docs/06-team-tasks.md) | Everyone |
| 7 | [Demo Script & Judge Q&A](docs/07-demo-script.md) | Presenter |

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
