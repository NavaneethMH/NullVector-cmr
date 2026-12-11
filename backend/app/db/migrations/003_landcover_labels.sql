-- Human land-cover labels for MineRegen candidate points (one per person per point)
CREATE TABLE IF NOT EXISTS landcover_label (
    id SERIAL PRIMARY KEY,
    point_id TEXT NOT NULL,
    label TEXT NOT NULL,
    labeller_sub TEXT NOT NULL,
    labeller_role TEXT NOT NULL,
    imagery TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_label_point_labeller UNIQUE (point_id, labeller_sub)
);

CREATE INDEX IF NOT EXISTS idx_landcover_label_point ON landcover_label (point_id);
CREATE INDEX IF NOT EXISTS idx_landcover_label_labeller ON landcover_label (labeller_sub);
