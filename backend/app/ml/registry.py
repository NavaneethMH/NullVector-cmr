from typing import Any, Dict, List, Optional

_MODEL_REGISTRY: List[Dict[str, Any]] = [
    {
        "model_id": "mineregen-rf-v1",
        "name": "MineRegen Land-Cover Random Forest",
        "module": "mineregen",
        "algorithm": "RandomForestClassifier (scikit-learn)",
        "version": "1.0.0-untrained",
        "training_dataset": "PENDING (requires >= 50 labelled Sentinel-2 pixels per class)",
        "features": ["B2", "B3", "B4", "B8", "NDVI"],
        "validation_methodology": "GroupShuffleSplit (spatial groups to prevent pixel leakage)",
        "evaluation_metrics": None,
        "artifact_location": None,
        "evidence_class": "MODELLED",
        "deployment_status": "BLOCKED",
    }
]


def list_models() -> List[Dict[str, Any]]:
    return list(_MODEL_REGISTRY)


def get_model(model_id: str) -> Optional[Dict[str, Any]]:
    for m in _MODEL_REGISTRY:
        if m["model_id"] == model_id:
            return dict(m)
    return None
