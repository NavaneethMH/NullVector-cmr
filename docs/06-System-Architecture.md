# 06 — System Architecture Document

> **What this document answers:** what the main parts of the system are, how they talk to each other, and why it is designed this way.

## 1. Architecture in one picture (MVP)

```mermaid
flowchart LR
    subgraph Offline["Offline (run once, on a laptop or Colab)"]
        R1[(Sentinel-2 images)] --> P3[prepare_ndvi.py]
        R2[(TROPOMI CH4 files)] --> P2[prepare_methane.py]
        R3[(CGWB well data)] --> P1[prepare_wells.py]
    end

    P1 --> F[(backend/data/ files<br/>CSV, GeoJSON, PNG, JSON)]
    P2 --> F
    P3 --> F
    H[interventions.csv<br/>written by team] --> F

    subgraph Server["Backend: FastAPI on Render"]
        API[Routes] --> AN[analysis/ functions]
        AN --> F
    end

    subgraph Browser["Frontend: React on Vercel"]
        UI[Pages + Leaflet map + charts]
    end

    UI -- HTTPS JSON --> API
    UI -- PNG overlays --> API
```

## 2. Components

| Component | Responsibility | Technology | Owner |
|---|---|---|---|
| Offline scripts | Turn raw satellite and well data into small, clean files | Python, Rasterio, GeoPandas | M3, M4 |
| Data folder | Store prepared data per site | Files | M2 |
| API routes | Validate requests, call analysis, return JSON | FastAPI, Pydantic | M2 |
| Analysis functions | Limit checks, IDW, anomaly flags, NDVI stats, optimisation | Pandas, NumPy, scikit-learn | M3, M4 |
| Frontend | Screens, map, charts, mode toggle | React, TS, Leaflet, Recharts | M1 |

## 3. Backend layering

```
backend/app/
├── main.py              creates the FastAPI app, CORS, mounts /static
├── routes/              HTTP layer: parse input, return output, no maths here
│   ├── sites.py
│   ├── aquatrace.py
│   ├── methanemap.py
│   ├── mineregen.py
│   ├── optimisation.py
│   └── dashboard.py
├── analysis/            pure functions: data in, result out, no HTTP
│   ├── water_limits.py
│   ├── idw.py
│   ├── methane_anomaly.py
│   ├── ndvi_stats.py
│   └── optimiser.py
├── models.py            Pydantic response/request models
└── data_access.py       the only place that reads files from backend/data/
```

**Rule:** routes call analysis, and analysis never imports FastAPI. This keeps the maths testable with plain pytest and makes it easy to swap files for a database later (only `data_access.py` would change).

## 4. Frontend structure

```
frontend/src/
├── api/client.ts         one fetch wrapper using VITE_API_BASE_URL
├── api/mocks/            JSON copies of API examples (used until the backend is ready)
├── context/ModeContext.tsx  Public/Technical state
├── components/           TopBar, EvidenceBadge, MapView, SyntheticBanner, ErrorState
└── pages/                Welcome, Overview, AquaTrace, MethaneMap, MineRegen, Optimise, About
```

## 5. Request sequence example (optimisation)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as React page
    participant API as FastAPI
    participant OPT as optimiser.py
    participant D as data_access.py

    U->>FE: Move weight slider
    FE->>API: POST /api/optimisation/allocate {budget, weights}
    API->>D: load_interventions()
    D-->>API: list of interventions
    API->>OPT: allocate(items, budget, weights)
    OPT-->>API: selected, not_selected, totals
    API-->>FE: JSON + evidence
    FE-->>U: Updated list and cost bar
```

## 6. Key design decisions

| # | Decision | Reason | Trade-off |
|---|---|---|---|
| D1 | One app with three modules, not three apps | Shared map, mode toggle, and optimisation | Modules must agree on the evidence format |
| D2 | Precompute satellite products offline | Demo reliability; free hosting cannot run heavy GDAL jobs | No live analysis of new locations |
| D3 | Files instead of a database for the MVP | 3 sites; zero setup | Doesn't scale; no spatial queries |
| D4 | One mode toggle instead of two UIs | Half the frontend work | Pages must handle both levels of detail |
| D5 | Optimisation works on intervention attributes, not raw measurements | Avoids a meaningless combined pollution score | Depends on estimated ratings |
| D6 | Raster results served as PNG + bounds | Leaflet shows them easily and they are small | No pixel-value hover in the MVP |

## 7. Target architecture (after the hackathon)

```mermaid
flowchart LR
    S[Scheduled ingest jobs<br/>STAC / Earth Engine] --> Q[Task queue workers]
    Q --> DB[(PostgreSQL + PostGIS)]
    Q --> OS[(Object storage<br/>Cloud-optimised GeoTIFFs)]
    API[FastAPI] --> DB
    API --> OS
    FE[React] --> API
    TS[Tile server] --> OS
    FE --> TS
```

Changes from the MVP: a real database (see 07), scheduled data ingestion, a tile server for rasters, and user uploads processed in background jobs.

### Proposed Extensions (Phases 3–4, Unvalidated Scope)
- **Auth Service:** Role-based access (`Citizen`, `Researcher`, `Environmental Agency`, `Administrator`), decoupled from the Public/Technical UI mode.
- **TerraScan Pipeline:** Photo upload → EXIF/GPS extraction + user confirmation → visual screening + location-based module lookup → evidence-aware report.
- **3D GIS & Motion Layer:** MapLibre/Deck.gl 3D terrain & boundaries, Framer Motion transitions, and selective Three.js scenes.
- **Live Intelligence:** WebSocket channel for long-running ingestion/processing status updates.

## 8. Security (MVP level)
- Read-only public API. No user data is stored.
- CORS restricted to the frontend's domain.
- If upload is added: size limit, column validation, and files parsed with Pandas only (never executed).
- Data-provider credentials are used only by offline scripts and are never deployed.
