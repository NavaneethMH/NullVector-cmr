"""Model persistence and registry.

Every trained model is stored as a joblib artefact plus a JSON metadata
sidecar (feature schema, metrics, training provenance, version). Loading
validates the feature schema so stale artefacts from an older feature set
are never used for inference.

Artifacts live in ``<repo>/ml/saved_models`` and are excluded from git.
"""

import json
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.config import PROJECT_ROOT

MODEL_DIR = PROJECT_ROOT / "ml" / "saved_models"
REGISTRY_PATH = MODEL_DIR / "registry.json"

_registry_lock = threading.Lock()


@dataclass
class ModelBundle:
    name: str
    model: Any
    metadata: Dict[str, Any]

    @property
    def features(self) -> Optional[List[str]]:
        return self.metadata.get("features")

    @property
    def metrics(self) -> Dict[str, Any]:
        return self.metadata.get("metrics", {})


def _model_path(name: str):
    return MODEL_DIR / f"{name}.joblib"


def _meta_path(name: str):
    return MODEL_DIR / f"{name}.meta.json"


def save_model(name: str, model: Any, metadata: Dict[str, Any]) -> Dict[str, Any]:
    """Persist a model + metadata. Returns the metadata that was stored."""
    import joblib

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, _model_path(name))
    meta = {
        **metadata,
        "name": name,
        "saved_at": datetime.now(timezone.utc).isoformat(),
    }
    with open(_meta_path(name), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, default=str)
    _update_registry(name, meta)
    return meta


def load_model(name: str, expected_features: Optional[List[str]] = None) -> Optional[ModelBundle]:
    """Load a persisted model, validating the feature schema if requested."""
    if not _model_path(name).exists() or not _meta_path(name).exists():
        return None
    try:
        import joblib

        with open(_meta_path(name), encoding="utf-8") as f:
            meta = json.load(f)
        if expected_features is not None and meta.get("features") != list(expected_features):
            return None  # stale artefact - caller retrains
        model = joblib.load(_model_path(name))
        return ModelBundle(name=name, model=model, metadata=meta)
    except Exception:
        return None


def load_metadata(name: str) -> Optional[Dict[str, Any]]:
    if not _meta_path(name).exists():
        return None
    try:
        with open(_meta_path(name), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


def _update_registry(name: str, meta: Dict[str, Any]) -> None:
    with _registry_lock:
        registry: Dict[str, Any] = {}
        if REGISTRY_PATH.exists():
            try:
                registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
            except Exception:
                registry = {}
        registry[name] = {
            "version": meta.get("version"),
            "model_name": meta.get("model_name"),
            "metrics": meta.get("metrics"),
            "dataset": meta.get("training", {}).get("dataset"),
            "dataset_source": meta.get("training", {}).get("provenance", {}).get("source"),
            "is_simulated_data": meta.get("training", {}).get("provenance", {}).get("is_simulated"),
            "saved_at": meta.get("saved_at"),
        }
        REGISTRY_PATH.write_text(json.dumps(registry, indent=2, default=str), encoding="utf-8")


def registry() -> Dict[str, Any]:
    if not REGISTRY_PATH.exists():
        return {}
    try:
        return json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}