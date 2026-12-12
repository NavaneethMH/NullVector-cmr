from typing import Any, Dict
import numpy as np

def _sklearn():
    try:
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
        from sklearn.model_selection import GroupShuffleSplit
        return RandomForestClassifier, accuracy_score, classification_report, confusion_matrix, GroupShuffleSplit
    except Exception as e:
        raise RuntimeError("scikit-learn is required for this feature. Install backend requirements.") from e


class TrainingBlocked(RuntimeError):
    """Training must not start: the data does not meet the readiness rules."""


def validate_training_dataset(features: np.ndarray, labels: np.ndarray, min_per_class: int = 50) -> Dict[str, Any]:
    if len(features) != len(labels):
        raise ValueError("Features and labels must have the same length.")
    unique, counts = np.unique(labels, return_counts=True)
    class_counts = {str(k): int(v) for k, v in zip(unique, counts)}
    if len(unique) < 2:
        raise ValueError("At least 2 land-cover classes are required.")
    if any(c < min_per_class for c in counts):
        raise ValueError(f"Each class requires at least {min_per_class} labelled samples; got {class_counts}.")
    return {"total_samples": int(len(labels)), "class_counts": class_counts}


def train_landcover_rf(
    features: np.ndarray,
    labels: np.ndarray,
    spatial_groups: np.ndarray,
    n_estimators: int = 100,
    random_state: int = 42,
    min_per_class: int = 50,
) -> Dict[str, Any]:
    RandomForestClassifier, accuracy_score, classification_report, confusion_matrix, GroupShuffleSplit = _sklearn()
    meta = validate_training_dataset(features, labels, min_per_class=min_per_class)
    splitter = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=random_state)
    train_idx, test_idx = next(splitter.split(features, labels, groups=spatial_groups))

    clf = RandomForestClassifier(n_estimators=n_estimators, random_state=random_state)
    clf.fit(features[train_idx], labels[train_idx])
    preds = clf.predict(features[test_idx])

    return {
        "model": clf,
        "evidence_class": "MODELLED",
        "dataset_summary": meta,
        "overall_accuracy": round(float(accuracy_score(labels[test_idx], preds)), 4),
        "confusion_matrix": confusion_matrix(labels[test_idx], preds).tolist(),
        "classification_report": classification_report(labels[test_idx], preds, output_dict=True, zero_division=0),
    }
