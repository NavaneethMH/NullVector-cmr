-- TerraScan photo submissions; storage_path is set only when the photo was uploaded
CREATE TABLE IF NOT EXISTS terrascan_submission (
    id TEXT PRIMARY KEY,
    owner_sub TEXT NOT NULL,
    filename TEXT NOT NULL,
    image_format TEXT NOT NULL,
    size_bytes INT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lon DOUBLE PRECISION NOT NULL,
    exif_lat DOUBLE PRECISION,
    exif_lon DOUBLE PRECISION,
    nearest_site_id TEXT,
    distance_km DOUBLE PRECISION,
    storage_path TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_terrascan_submission_owner ON terrascan_submission (owner_sub);
