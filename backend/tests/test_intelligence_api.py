"""API tests for Sentinel AI, the Optimizer, reports and data sources."""


def test_sentinel_ai_top_risk_query(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "Which monitored location needs attention first?"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "top_risk"
    assert body["tool_calls"]
    assert body["sites"]
    assert body["limitations"]
    assert body["llm_used"] is False


def test_sentinel_ai_module_specific(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "Which landfill has the highest methane-related risk?"})
    body = resp.json()
    assert body["module"] == "methane"
    assert all(s["module"] == "methane" for s in body["sites"])


def test_sentinel_ai_budget_query(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "What interventions can be implemented within a budget of 5 lakh?"})
    body = resp.json()
    assert body["intent"] == "optimize_budget"
    assert body["sites"]


def test_sentinel_ai_budget_without_number_asks(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "What interventions fit my budget?"})
    assert resp.json()["intent"] == "optimize_budget"
    assert "budget" in resp.json()["answer"].lower()


def test_sentinel_ai_rising_risks(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "What environmental risks are increasing?"})
    assert resp.json()["intent"] == "rising_risks"


def test_sentinel_ai_summary(client):
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": "Give me a summary of the environmental status"})
    body = resp.json()
    assert body["intent"] == "module_summary"
    assert "MethaneMap" in body["answer"]


def test_sentinel_ai_explain(client):
    top = client.post("/api/v1/sentinel-ai/query", json={"query": "Which monitored location needs attention first?"}).json()["sites"][0]
    resp = client.post("/api/v1/sentinel-ai/query", json={"query": f"Explain why site {top['site_id']} has been classified as high risk"})
    body = resp.json()
    assert body["intent"] == "explain_risk"
    assert any(t["tool"] == "explain_risk" for t in body["tool_calls"])


def test_sentinel_ai_tools_catalogue(client):
    body = client.get("/api/v1/sentinel-ai/tools").json()
    names = {t["name"] for t in body["tools"]}
    assert {"top_risk_sites", "optimize_budget", "explain_risk"} <= names
    assert body["llm_required"] is False


def test_optimizer_run_persists(client):
    resp = client.post("/api/v1/optimizer/run", json={"budget": 3_000_000})
    assert resp.status_code == 200
    body = resp.json()
    assert body["solver_status"] in {"OPTIMAL", "FEASIBLE"}
    assert body["total_cost"] <= 3_000_000
    assert body["run_id"] is not None
    assert body["is_estimate"] is True
    assert "not verified" in body["explanation"]

    runs = client.get("/api/v1/optimizer/runs").json()
    assert any(r["id"] == body["run_id"] for r in runs)


def test_optimizer_module_scope(client):
    body = client.post("/api/v1/optimizer/run", json={"budget": 50_000_000, "module": "aqua"}).json()
    assert all(s["module"] == "aqua" for s in body["selected"])


def test_optimizer_budget_changes_plan(client):
    low = client.post("/api/v1/optimizer/run", json={"budget": 500_000}).json()
    high = client.post("/api/v1/optimizer/run", json={"budget": 5_000_000}).json()
    assert high["expected_benefit_score"] > low["expected_benefit_score"]
    assert len(high["selected"]) > len(low["selected"])


def test_optimizer_curve(client):
    points = client.get("/api/v1/optimizer/curve").json()
    assert len(points) == 16
    benefits = [p["benefit"] for p in points]
    assert benefits == sorted(benefits)  # monotonic non-decreasing


def test_optimizer_what_if(client):
    resp = client.post("/api/v1/optimizer/what-if", json={
        "budget": 3_000_000, "methane_weight": 1.5, "aqua_weight": 1.0,
        "mine_weight": 0.5, "intervention_efficiency_delta": 0.2,
    })
    assert resp.status_code == 200
    body = resp.json()
    assert "baseline" in body and "scenario" in body
    assert "NOT a forecast" in body["disclaimer"]


def test_optimizer_validation(client):
    assert client.post("/api/v1/optimizer/run", json={"budget": -5}).status_code == 422


def test_reports_generate_and_download(client):
    resp = client.post("/api/v1/reports/generate", json={"format": "html", "title": "Pytest Report"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["format"] == "html"
    download = client.get(f"/api/v1/reports/{body['id']}/download")
    assert download.status_code == 200
    assert "TerraSentinel" in download.text
    assert "model estimates" in download.text.lower()


def test_reports_csv(client):
    resp = client.post("/api/v1/reports/generate", json={"format": "csv"})
    assert resp.status_code == 200
    download = client.get(f"/api/v1/reports/{resp.json()['id']}/download")
    assert download.status_code == 200
    assert "site_id" in download.text


def test_reports_list(client):
    assert client.get("/api/v1/reports").status_code == 200


def test_data_sources_catalogue(client):
    sources = client.get("/api/v1/data-sources").json()
    ids = {s["id"] for s in sources}
    assert {"sentinel-2", "cgwb", "demo-dataset"} <= ids
    assert all(s["attribution"] for s in sources)
    demo = next(s for s in sources if s["id"] == "demo-dataset")
    assert "SYNTHETIC" in demo["note"]

    datasets = client.get("/api/v1/data-sources/datasets").json()
    assert any(d["is_simulated"] for d in datasets)