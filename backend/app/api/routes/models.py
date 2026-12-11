"""Model cards and registry endpoints.

Exposes the trained-model registry with metrics, training provenance and
limitations. Nothing here claims real-world accuracy: metrics are measured
on whatever training data is loaded (synthetic demo by default).
"""

from typing import Any, Dict

from fastapi import APIRouter

from app.modules.aqua import ml as aqua_ml
from app.modules.common.model_store import registry
from app.modules.methane import ml as methane_ml
from app.modules.mine import ml as mine_ml

router = APIRouter()


@router.get("/cards")
def model_cards() -> Dict[str, Any]:
    return {
        "methane": methane_ml.model_card(),
        "aqua": aqua_ml.model_card(),
        "mine": mine_ml.model_card(),
        "note": (
            "All metrics are measured on the loaded training data (synthetic demo unless a "
            "curated dataset is present in ml/datasets). They do not establish real-world accuracy."
        ),
    }


@router.get("/registry")
def model_registry() -> Dict[str, Any]:
    return registry()