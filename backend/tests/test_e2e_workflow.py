"""End-to-end demonstration workflow test.

Mirrors the 3-minute judge journey:
  threat identified -> evidence -> AI risk -> explanation ->
  optimizer plan -> budget change -> revised plan -> report.
"""


def test_full_decision_cycle(client):
    # 1. Unified overview identifies a threat
    overview = client.get("/api/v1/command-center/overview").json()
    assert overview["total_sites"] > 0
    top = overview["high_risk_locations"][0]

    # 2. Evidence for the location is available from its module
    if top["module"] == "methane":
        detail = client.get(f"/api/v1/methane/sites/{top['site_id']}").json()
        assert detail["ch4_history"]
        analyzed = client.post(f"/api/v1/methane/sites/{top['site_id']}/analyze").json()
    elif top["module"] == "aqua":
        detail = client.get(f"/api/v1/aqua/sites/{top['site_id']}").json()
        assert detail["parameter_history"]
        analyzed = client.post(f"/api/v1/aqua/sites/{top['site_id']}/analyze").json()
    else:
        detail = client.get(f"/api/v1/mine/sites/{top['site_id']}").json()
        assert detail["ndvi_history"]
        analyzed = client.post(f"/api/v1/mine/sites/{top['site_id']}/analyze").json()
    assert analyzed["confidence"] is not None

    # 3. Sentinel AI explains why the location matters
    explain = client.post(
        "/api/v1/sentinel-ai/query",
        json={"query": f"Explain why site {top['site_id']} is high risk"},
    ).json()
    assert explain["answer"]
    assert explain["limitations"]

    # 4. Optimizer determines what to address first
    plan_a = client.post("/api/v1/optimizer/run", json={"budget": 1_000_000}).json()
    assert plan_a["selected"]

    # 5. Budget changes -> revised plan
    plan_b = client.post("/api/v1/optimizer/run", json={"budget": 5_000_000}).json()
    assert plan_b["expected_benefit_score"] > plan_a["expected_benefit_score"]

    # 6. Professional report generated
    report = client.post("/api/v1/reports/generate", json={"format": "html", "site_id": top["site_id"]}).json()
    download = client.get(f"/api/v1/reports/{report['id']}/download")
    assert download.status_code == 200
    assert "Limitations" in download.text