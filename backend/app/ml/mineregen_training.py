"""Rules for turning human labels into MineRegen training data, and the gate before training."""
from collections import defaultdict
from typing import Dict, Iterable, Tuple

from app.analysis.landcover_rf import TrainingBlocked

CLASSES = ("mining_disturbed", "natural_barren", "tree_cover", "shrub_grass", "cropland", "built_up", "water")
SPLITS = ("train", "validation", "test")
MIN_PER_CLASS_PER_SPLIT = 50


def verified_labels(rows: Iterable[Tuple[str, str, str]]) -> Tuple[Dict[str, str], int]:
    """(point_id, labeller, label) rows -> {point_id: class} where 2+ people agree, and a count of disagreements."""
    by_point = defaultdict(dict)
    for pid, who, label in rows:
        by_point[pid][who] = label
    verified, disagreements = {}, 0
    for pid, votes in by_point.items():
        real = [v for v in votes.values() if v != "unsure"]
        if len(votes) < 2:
            continue
        if len(real) >= 2 and len(set(real)) == 1:
            verified[pid] = real[0]
        elif len(set(real)) > 1:
            disagreements += 1
    return verified, disagreements


def check_readiness(counts: Dict[str, Dict[str, int]]) -> None:
    """Raise TrainingBlocked naming every split and class still short of the minimum."""
    short = [f"{s}/{c}: {counts.get(s, {}).get(c, 0)} of {MIN_PER_CLASS_PER_SPLIT}"
             for s in SPLITS for c in CLASSES if counts.get(s, {}).get(c, 0) < MIN_PER_CLASS_PER_SPLIT]
    if short:
        raise TrainingBlocked("Not enough human-verified points. Still short: " + "; ".join(short))
