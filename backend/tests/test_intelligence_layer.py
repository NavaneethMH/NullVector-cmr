"""Tests for the cross-module hotspot clustering and priority ranking."""


def test_hotspot_clusters(client):
    resp = client.get("/api/v1/command-center/hotspot-clusters", params={"eps_km": 150, "min_samples": 2})
    assert resp.status_code == 200
    body = resp.json()
    assert body["available"] is True
    assert body["n_points"] >= 28
    assert body["n_clusters"] >= 1
    # Delhi-area landfills should cluster together at 150 km eps
    delhi_cluster_found = any(
        c["center"]["latitude"] > 26 and c["center"]["latitude"] < 30 and c["center"]["longitude"] > 74 and c["center"]["longitude"] < 80
        for c in body["clusters"]
    )
    assert delhi_cluster_found
    assert "screening aid" in body["message"]


def test_priority_ranking_explainable(client):
    resp = client.get("/api/v1/command-center/priority-ranking", params={"limit": 5})
    assert resp.status_code == 200
    ranking = resp.json()
    assert len(ranking) == 5
    scores = [r["priority_score"] for r in ranking]
    assert scores == sorted(scores, reverse=True)
    top = ranking[0]
    assert 0 <= top["priority_score"] <= 100
    assert len(top["factors"]) == 6
    assert abs(sum(f["contribution"] for f in top["factors"]) - top["priority_score"]) < 0.1
    assert "placeholder" in top["exposure_note"]