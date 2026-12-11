"""Train all TerraSentinel models and persist a metrics summary.

Usage (Windows):
    cd backend  (so `app` is importable)
    python ..\\ml\\train_all.py

All models are trained on clearly-labelled SYNTHETIC demo datasets. Metrics
describe demo performance only and are written to ml/saved_models/metrics.json.
"""

import json
import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
sys.path.insert(0, BACKEND_DIR)

from app.modules.aqua import ml as aqua_ml  # noqa: E402
from app.modules.methane import ml as methane_ml  # noqa: E402
from app.modules.mine import ml as mine_ml  # noqa: E402


def main() -> None:
    print("Training MethaneMap XGBoost regressor ...")
    methane = methane_ml.train_model()
    print("  ", methane)

    print("Training AquaTrace RandomForest regressor ...")
    aqua = aqua_ml.train_model()
    print("  ", aqua)

    print("Training MineRegen RandomForest land-cover classifier ...")
    mine = mine_ml.train_classifier()
    print("  ", mine)

    out_dir = os.path.join(os.path.dirname(__file__), "saved_models")
    os.makedirs(out_dir, exist_ok=True)
    summary = {
        "note": "Metrics measured on synthetic demo holdout data, not real environmental datasets.",
        "methane": methane,
        "aqua": aqua,
        "mine": mine,
    }
    with open(os.path.join(out_dir, "metrics.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(f"\nSaved metrics to {os.path.join(out_dir, 'metrics.json')}")


if __name__ == "__main__":
    main()