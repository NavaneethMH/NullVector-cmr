"""Cross-validated evaluation of the TerraSentinel demo models.

Usage:
    cd backend
    python ..\\ml\\evaluation\\evaluate.py
"""

import json
import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path.insert(0, BACKEND_DIR)


def evaluate_methane() -> dict:
    from sklearn.metrics import mean_absolute_error, r2_score
    from sklearn.model_selection import cross_val_predict, cross_val_score, KFold
    from xgboost import XGBRegressor

    from app.modules.methane.ml import FEATURES, _synthetic_training_frame

    df = _synthetic_training_frame()
    X, y = df[FEATURES], df["risk_score"]
    model = XGBRegressor(n_estimators=140, max_depth=4, learning_rate=0.08, random_state=42)
    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    pred = cross_val_predict(model, X, y, cv=kf)
    r2 = cross_val_score(model, X, y, cv=kf, scoring="r2")
    return {
        "model": "methane-xgboost",
        "cv_mae": round(float(mean_absolute_error(y, pred)), 4),
        "cv_r2": round(float(r2.mean()), 4),
        "cv_r2_std": round(float(r2.std()), 4),
        "folds": 5,
        "dataset": "synthetic-demo-methane-v1",
    }


def evaluate_aqua() -> dict:
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.metrics import mean_absolute_error, r2_score
    from sklearn.model_selection import cross_val_predict, cross_val_score, KFold

    from app.modules.aqua.ml import FEATURES, _synthetic_training_frame

    df = _synthetic_training_frame()
    X, y = df[FEATURES], df["risk_score"]
    model = RandomForestRegressor(n_estimators=180, max_depth=6, random_state=7, n_jobs=-1)
    kf = KFold(n_splits=5, shuffle=True, random_state=7)
    pred = cross_val_predict(model, X, y, cv=kf)
    r2 = cross_val_score(model, X, y, cv=kf, scoring="r2")
    return {
        "model": "aqua-randomforest",
        "cv_mae": round(float(mean_absolute_error(y, pred)), 4),
        "cv_r2": round(float(r2.mean()), 4),
        "cv_r2_std": round(float(r2.std()), 4),
        "folds": 5,
        "dataset": "synthetic-demo-aqua-v1",
    }


def main() -> None:
    results = {
        "note": "5-fold cross-validation on synthetic demo data. Not representative of real-world performance.",
        "methane": evaluate_methane(),
        "aqua": evaluate_aqua(),
    }
    print(json.dumps(results, indent=2))
    out = os.path.join(os.path.dirname(__file__), "evaluation_results.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"\nSaved to {out}")


if __name__ == "__main__":
    main()