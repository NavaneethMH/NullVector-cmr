"""Training-data loading with provenance.

Each ML module calls :func:`load_or_generate` with a dataset key and a
synthetic generator. If a curated CSV exists at
``<repo>/ml/datasets/<key>.csv`` it is used instead - this is the drop-in
path for real environmental data. An optional sidecar
``<key>.meta.json`` can declare provenance:

    {"is_simulated": false, "source": "CGWB export 2024", "license": "..."}

Without a sidecar the data is reported as ``user_provided_unverified`` so
nothing is claimed about its origin.
"""

import json
from typing import Any, Callable, Dict, Tuple

from app.core.config import PROJECT_ROOT

DATASET_DIR = PROJECT_ROOT / "ml" / "datasets"


def load_or_generate(
    dataset_key: str,
    generator: Callable[[], "Any"],
) -> Tuple["Any", Dict[str, Any]]:
    """Return (dataframe, provenance). Uses a CSV file when present."""
    import pandas as pd

    csv_path = DATASET_DIR / f"{dataset_key}.csv"
    meta_path = DATASET_DIR / f"{dataset_key}.meta.json"

    if csv_path.exists():
        df = pd.read_csv(csv_path)
        sidecar: Dict[str, Any] = {}
        if meta_path.exists():
            try:
                sidecar = json.loads(meta_path.read_text(encoding="utf-8"))
            except Exception:
                sidecar = {}
        provenance = {
            "source": "file",
            "path": str(csv_path),
            "dataset": dataset_key,
            "is_simulated": sidecar.get("is_simulated"),
            "origin": sidecar.get("source", "user_provided_unverified"),
            "license": sidecar.get("license"),
            "n_rows": int(len(df)),
            "note": (
                "Curated dataset loaded from ml/datasets. "
                + ("Declared synthetic by sidecar metadata." if sidecar.get("is_simulated") else
                   "Origin declared in sidecar metadata." if sidecar else
                   "No sidecar metadata: origin unverified.")
            ),
        }
        return df, provenance

    df = generator()
    provenance = {
        "source": "generator",
        "dataset": dataset_key,
        "is_simulated": True,
        "origin": "TerraSentinel synthetic demo generator",
        "license": "CC0 (synthetic)",
        "n_rows": int(len(df)),
        "note": "Synthetic demo data generated in-process. Not real environmental measurements.",
    }
    return df, provenance


def available_datasets() -> Dict[str, Any]:
    """List curated CSV datasets available for training."""
    if not DATASET_DIR.exists():
        return {}
    out = {}
    for path in sorted(DATASET_DIR.glob("*.csv")):
        out[path.stem] = {"path": str(path), "bytes": path.stat().st_size}
    return out