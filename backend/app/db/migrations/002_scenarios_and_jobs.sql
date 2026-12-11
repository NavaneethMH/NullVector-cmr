-- Stage 3 Migration: Saved Scenarios and Ingestion Jobs
CREATE TABLE IF NOT EXISTS saved_scenario (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    name TEXT NOT NULL,
    budget BIGINT NOT NULL,
    weights JSONB NOT NULL,
    total_cost BIGINT NOT NULL,
    utilisation_pct DOUBLE PRECISION NOT NULL,
    selected_count INT NOT NULL,
    total_score DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_scenario_owner_sub ON saved_scenario (owner_sub);

CREATE TABLE IF NOT EXISTS ingestion_job (
    job_id TEXT PRIMARY KEY,
    dedup_key TEXT NOT NULL UNIQUE,
    source TEXT NOT NULL,
    region TEXT NOT NULL,
    dataset TEXT NOT NULL,
    acquisition_date TEXT NOT NULL,
    status TEXT NOT NULL,
    retries INT NOT NULL DEFAULT 0,
    max_retries INT NOT NULL DEFAULT 2,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ingestion_job_status ON ingestion_job (status);
