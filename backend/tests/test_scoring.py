"""Unit tests for the cross-module scoring engine (no database required)."""

from app.modules.intelligence.scoring import (
    DEFAULT_WEIGHTS,
    explain_priority,
    normalise,
    risk_level_from_score,
    weighted_score,
)


def test_risk_level_thresholds():
    # Unified bands shared by all modules: >=75 critical, >=55 high, >=30 medium
    assert risk_level_from_score(0) == "low"
    assert risk_level_from_score(29.9) == "low"
    assert risk_level_from_score(30) == "medium"
    assert risk_level_from_score(54.9) == "medium"
    assert risk_level_from_score(55) == "high"
    assert risk_level_from_score(74.9) == "high"
    assert risk_level_from_score(75) == "critical"
    assert risk_level_from_score(100) == "critical"


def test_normalise_clamps():
    assert normalise(5, 0, 10) == 0.5
    assert normalise(-5, 0, 10) == 0.0
    assert normalise(15, 0, 10) == 1.0
    assert normalise(5, 10, 10) == 0.0  # degenerate range


def test_weighted_score_bounds():
    factors = {k: 0.5 for k in DEFAULT_WEIGHTS}
    assert weighted_score(factors) == 50.0
    assert weighted_score({k: 1.0 for k in DEFAULT_WEIGHTS}) == 100.0
    assert weighted_score({k: 0.0 for k in DEFAULT_WEIGHTS}) == 0.0


def test_explain_priority_is_transparent():
    result = explain_priority(severity=0.8, urgency=0.6, impact=0.7, confidence=0.9, feasibility=0.5)
    assert 0 <= result.score <= 100
    assert result.risk_level in {"low", "medium", "high", "critical"}
    # contributions must sum to the score
    assert abs(sum(f.contribution for f in result.factors) - result.score) < 0.1
    # every factor is explained
    assert all(f.explanation for f in result.factors)
    assert len(result.factors) == 6


def test_explain_priority_monotonic_in_severity():
    low = explain_priority(severity=0.2, urgency=0.5, impact=0.5, confidence=0.5, feasibility=0.5)
    high = explain_priority(severity=0.9, urgency=0.5, impact=0.5, confidence=0.5, feasibility=0.5)
    assert high.score > low.score