-- Phase 3 PostGIS Migration (07-Database-Design.md Part B)
CREATE EXTENSION IF NOT EXISTS postgis;

DO $$ BEGIN
    CREATE TYPE evidence_class AS ENUM ('OBSERVED', 'DERIVED', 'MODELLED', 'SYNTHETIC');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE module_name AS ENUM ('aquatrace', 'methanemap', 'mineregen');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS data_source (
    source_id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT,
    licence TEXT
);

CREATE TABLE IF NOT EXISTS site (
    site_id TEXT PRIMARY KEY,
    module module_name NOT NULL,
    name TEXT NOT NULL,
    geom GEOMETRY(Geometry, 4326)
);

CREATE TABLE IF NOT EXISTS well (
    well_id TEXT PRIMARY KEY,
    site_id TEXT REFERENCES site(site_id),
    location GEOMETRY(Point, 4326) NOT NULL,
    source_type TEXT
);

CREATE TABLE IF NOT EXISTS water_sample (
    sample_id BIGSERIAL PRIMARY KEY,
    well_id TEXT REFERENCES well(well_id),
    sample_date DATE NOT NULL,
    ph NUMERIC,
    tds_mg_l NUMERIC,
    nitrate_mg_l NUMERIC,
    fluoride_mg_l NUMERIC,
    arsenic_mg_l NUMERIC,
    lead_mg_l NUMERIC,
    evidence_class evidence_class NOT NULL,
    source_id INT REFERENCES data_source(source_id)
);

CREATE TABLE IF NOT EXISTS methane_observation (
    obs_id BIGSERIAL PRIMARY KEY,
    site_id TEXT REFERENCES site(site_id),
    obs_date DATE NOT NULL,
    xch4_ppb NUMERIC NOT NULL,
    qa_value NUMERIC,
    pixel GEOMETRY(Polygon, 4326),
    evidence_class evidence_class NOT NULL,
    source_id INT REFERENCES data_source(source_id)
);

CREATE TABLE IF NOT EXISTS raster_product (
    product_id BIGSERIAL PRIMARY KEY,
    site_id TEXT REFERENCES site(site_id),
    product_type TEXT NOT NULL,
    acquired_on DATE NOT NULL,
    cloud_pct NUMERIC,
    file_uri TEXT NOT NULL,
    evidence_class evidence_class NOT NULL,
    source_id INT REFERENCES data_source(source_id)
);

CREATE TABLE IF NOT EXISTS intervention (
    intervention_id TEXT PRIMARY KEY,
    site_id TEXT REFERENCES site(site_id),
    name TEXT NOT NULL,
    cost_inr NUMERIC NOT NULL,
    urgency SMALLINT NOT NULL,
    impact SMALLINT NOT NULL,
    confidence SMALLINT NOT NULL,
    feasibility SMALLINT NOT NULL,
    basis TEXT NOT NULL
);
