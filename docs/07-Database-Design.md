# 07 — Database Design Document

> **What this document answers:** how data is stored. It has two parts:
> - **Part A: MVP (hackathon).** File-based storage. **This is what we build.**
> - **Part B: Future.** A PostgreSQL + PostGIS schema. **Not built in the MVP.** Designed now so the file formats map cleanly to tables later.

---

# Part A — MVP file storage

## A1. Folder layout

```
backend/data/
├── sites.json
├── interventions.csv
├── aqua-1/
│   ├── wells.csv
│   └── meta.json
├── methane-1/
│   ├── methane_series.csv
│   ├── site.geojson          landfill point + satellite pixel outline
│   └── meta.json
└── mine-1/
    ├── boundary.geojson
    ├── ndvi_before.png
    ├── ndvi_after.png
    ├── change.png
    └── meta.json
```

The column definitions for each CSV are in `hackathon/data-formats.md`. That file is the single source of truth for the formats.

## A2. `meta.json` (every site folder)

```json
{
  "site_id": "mine-1",
  "name": "Demo mine",
  "evidence_class": "DERIVED",
  "source": "Sentinel-2 L2A",
  "date_before": "2019-02-15",
  "date_after": "2024-02-10",
  "cloud_pct_before": 2.1,
  "cloud_pct_after": 4.8,
  "bounds": [[15.05, 76.35], [15.15, 76.45]],
  "stats": { "loss_ha": 120.5, "gain_ha": 14.2, "no_change_ha": 830.1 },
  "limitations": "Greener does not mean the soil or water is safe",
  "processing": "prepare_ndvi.py, NDVI change threshold ±0.2"
}
```

Each module adds its own fields; `site_id`, `evidence_class`, `source` and `limitations` are required everywhere.

## A3. Data rules
1. An empty value means "not measured". Never write 0 for missing data.
2. All coordinates are WGS84 (EPSG:4326), in decimal degrees.
3. Dates are ISO format: `YYYY-MM-DD`.
4. Synthetic files set `evidence_class` to `SYNTHETIC`.
5. Raw downloaded data is **not** committed to Git (too large). Only the prepared outputs are.

---

# Part B — Future PostgreSQL + PostGIS schema

## B1. Entity-relationship diagram

```mermaid
erDiagram
    SITE ||--o{ WELL : has
    WELL ||--o{ WATER_SAMPLE : has
    SITE ||--o{ METHANE_OBSERVATION : has
    SITE ||--o{ RASTER_PRODUCT : has
    SITE ||--o{ INTERVENTION : targets
    DATA_SOURCE ||--o{ WATER_SAMPLE : provides
    DATA_SOURCE ||--o{ METHANE_OBSERVATION : provides
    DATA_SOURCE ||--o{ RASTER_PRODUCT : provides

    SITE {
        text site_id PK
        text module
        text name
        geometry geom
    }
    WELL {
        text well_id PK
        text site_id FK
        geometry location
        text source_type
    }
    WATER_SAMPLE {
        bigint sample_id PK
        text well_id FK
        date sample_date
        numeric ph
        numeric tds_mg_l
        numeric nitrate_mg_l
        numeric fluoride_mg_l
        numeric arsenic_mg_l
        numeric lead_mg_l
        text evidence_class
        int source_id FK
    }
    METHANE_OBSERVATION {
        bigint obs_id PK
        text site_id FK
        date obs_date
        numeric xch4_ppb
        numeric qa_value
        geometry pixel
        text evidence_class
        int source_id FK
    }
    RASTER_PRODUCT {
        bigint product_id PK
        text site_id FK
        text product_type
        date acquired_on
        numeric cloud_pct
        text file_uri
        text evidence_class
        int source_id FK
    }
    INTERVENTION {
        text intervention_id PK
        text site_id FK
        text name
        numeric cost_inr
        smallint urgency
        smallint impact
        smallint confidence
        smallint feasibility
        text basis
    }
    DATA_SOURCE {
        int source_id PK
        text name
        text url
        text licence
    }
```

## B2. SQL (DDL)

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TYPE evidence_class AS ENUM ('OBSERVED', 'DERIVED', 'MODELLED', 'SYNTHETIC');
CREATE TYPE module_name   AS ENUM ('aquatrace', 'methanemap', 'mineregen');

CREATE TABLE data_source (
    source_id  SERIAL PRIMARY KEY,
    name       TEXT NOT NULL,
    url        TEXT,
    licence    TEXT
);

CREATE TABLE site (
    site_id  TEXT PRIMARY KEY,
    module   module_name NOT NULL,
    name     TEXT NOT NULL,
    geom     GEOMETRY(Geometry, 4326) NOT NULL
);
CREATE INDEX site_geom_idx ON site USING GIST (geom);

CREATE TABLE well (
    well_id      TEXT PRIMARY KEY,
    site_id      TEXT NOT NULL REFERENCES site(site_id),
    location     GEOMETRY(Point, 4326) NOT NULL,
    source_type  TEXT  -- borewell, open well, hand pump, ...
);
CREATE INDEX well_location_idx ON well USING GIST (location);

CREATE TABLE water_sample (
    sample_id      BIGSERIAL PRIMARY KEY,
    well_id        TEXT NOT NULL REFERENCES well(well_id),
    sample_date    DATE NOT NULL,
    ph             NUMERIC CHECK (ph BETWEEN 0 AND 14),
    tds_mg_l       NUMERIC CHECK (tds_mg_l >= 0),
    nitrate_mg_l   NUMERIC CHECK (nitrate_mg_l >= 0),
    fluoride_mg_l  NUMERIC CHECK (fluoride_mg_l >= 0),
    arsenic_mg_l   NUMERIC CHECK (arsenic_mg_l >= 0),
    lead_mg_l      NUMERIC CHECK (lead_mg_l >= 0),
    evidence_class evidence_class NOT NULL,
    source_id      INT REFERENCES data_source(source_id)
);
-- NULL = not measured. Never store 0 for a missing value.

CREATE TABLE methane_observation (
    obs_id          BIGSERIAL PRIMARY KEY,
    site_id         TEXT NOT NULL REFERENCES site(site_id),
    obs_date        DATE NOT NULL,
    xch4_ppb        NUMERIC NOT NULL,
    qa_value        NUMERIC,
    pixel           GEOMETRY(Polygon, 4326),
    evidence_class  evidence_class NOT NULL,
    source_id       INT REFERENCES data_source(source_id),
    UNIQUE (site_id, obs_date)
);

CREATE TABLE raster_product (
    product_id     BIGSERIAL PRIMARY KEY,
    site_id        TEXT NOT NULL REFERENCES site(site_id),
    product_type   TEXT NOT NULL,  -- ndvi, ndvi_change, ...
    acquired_on    DATE,
    cloud_pct      NUMERIC,
    file_uri       TEXT NOT NULL,  -- rasters stay in file/object storage, not in the DB
    evidence_class evidence_class NOT NULL,
    source_id      INT REFERENCES data_source(source_id)
);

CREATE TABLE intervention (
    intervention_id TEXT PRIMARY KEY,
    site_id         TEXT NOT NULL REFERENCES site(site_id),
    name            TEXT NOT NULL,
    cost_inr        NUMERIC NOT NULL CHECK (cost_inr > 0),
    urgency         SMALLINT CHECK (urgency BETWEEN 1 AND 5),
    impact          SMALLINT CHECK (impact BETWEEN 1 AND 5),
    confidence      SMALLINT CHECK (confidence BETWEEN 1 AND 5),
    feasibility     SMALLINT CHECK (feasibility BETWEEN 1 AND 5),
    basis           TEXT NOT NULL
);
```

## B3. Design notes
- **Rasters are not stored inside the database.** Only their path is (`file_uri`). Storing large images in Postgres makes backups slow.
- **The module is a column on `site`**, so the three modules share tables for sites and interventions but keep their own measurement tables. This follows the "no universal score" rule.
- **Example spatial query** (wells within 2 km of a point):
  ```sql
  SELECT well_id
  FROM well
  WHERE ST_DWithin(location::geography, ST_SetSRID(ST_MakePoint(77.60, 13.00), 4326)::geography, 2000);
  ```

## B4. Mapping MVP files → future tables

| MVP file | Future table |
|---|---|
| `sites.json` | `site` |
| `wells.csv` | `well` + `water_sample` |
| `methane_series.csv` | `methane_observation` |
| `mine-1/*.png` + `meta.json` | `raster_product` |
| `interventions.csv` | `intervention` |
