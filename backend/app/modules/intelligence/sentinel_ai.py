"""Sentinel AI - unified environmental intelligence assistant.

Architecture: a modular tool-based agent. The local engine parses intent
from the question, calls structured database tools, and composes an answer
strictly from retrieved records. If an external LLM is configured it can
polish the wording, but it never receives invented data.

The assistant NEVER invents measurements and always states its limitations.
"""

import re
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.intervention import Intervention
from app.models.monitored_site import MonitoredSite
from app.schemas.sentinel_ai import AIEvidence, AIQueryResponse, AIToolCall
from app.services import risk_service

MODULE_NAMES = {"methane": "MethaneMap", "aqua": "AquaTrace", "mine": "MineRegen"}

LIMITATIONS = [
    "Answers are derived only from records stored in TerraSentinel.",
    "Predictions are model estimates, not laboratory or field measurements.",
    "Demo datasets are synthetic and clearly labelled as such.",
]


@dataclass
class Tool:
    name: str
    description: str
    fn: Callable[..., Dict[str, Any]]


class SentinelAI:
    """Rule-based structured-query agent over TerraSentinel data."""

    def __init__(self, db: Session):
        self.db = db
        self.tools: Dict[str, Tool] = {
            "top_risk_sites": Tool("top_risk_sites", "Rank sites by latest risk score",
                                   self._tool_top_risk),
            "module_summary": Tool("module_summary", "Summarise a module",
                                   self._tool_module_summary),
            "site_detail": Tool("site_detail", "Details for one site",
                                self._tool_site_detail),
            "rising_risks": Tool("rising_risks", "Sites whose risk score increased",
                                 self._tool_rising),
            "optimize_budget": Tool("optimize_budget", "Interventions within a budget",
                                    self._tool_optimize),
            "explain_risk": Tool("explain_risk", "Explain a site's risk classification",
                                 self._tool_explain),
        }

    # ------------------------------------------------------------------ tools
    def _tool_top_risk(self, module: Optional[str] = None, limit: int = 5) -> Dict[str, Any]:
        rows = risk_service.latest_per_site(self.db, module=module)
        rows.sort(key=lambda t: float(t[1].score), reverse=True)
        return {
            "rows": [
                {
                    "site_id": s.id,
                    "site_name": s.name,
                    "module": s.module,
                    "region": s.region,
                    "latitude": float(s.latitude) if s.latitude is not None else None,
                    "longitude": float(s.longitude) if s.longitude is not None else None,
                    "risk_level": ra.risk_level,
                    "score": float(ra.score),
                    "confidence": float(ra.evidence_confidence) if ra.evidence_confidence is not None else None,
                    "assessed_at": ra.assessed_at.isoformat() if ra.assessed_at else None,
                    "model_version": ra.model_version,
                }
                for s, ra in rows[:limit]
            ],
            "total_assessed": len(rows),
        }

    def _tool_module_summary(self, module: Optional[str] = None) -> Dict[str, Any]:
        rows = risk_service.latest_per_site(self.db, module=module)
        by_module: Dict[str, Dict[str, Any]] = {}
        for site, ra in rows:
            bucket = by_module.setdefault(
                site.module, {"count": 0, "scores": [], "critical": 0, "high": 0}
            )
            bucket["count"] += 1
            bucket["scores"].append(float(ra.score))
            if ra.risk_level == "critical":
                bucket["critical"] += 1
            elif ra.risk_level == "high":
                bucket["high"] += 1
        summary = {
            m: {
                "sites": v["count"],
                "avg_score": round(sum(v["scores"]) / len(v["scores"]), 2) if v["scores"] else 0,
                "max_score": round(max(v["scores"]), 2) if v["scores"] else 0,
                "critical": v["critical"],
                "high": v["high"],
            }
            for m, v in by_module.items()
        }
        return {"summary": summary, "total_sites": sum(v["sites"] for v in summary.values())}

    def _tool_site_detail(self, site_id: int) -> Dict[str, Any]:
        site = self.db.get(MonitoredSite, site_id)
        if not site:
            return {"found": False}
        history = risk_service.score_history(self.db, site_id, limit=6)
        return {
            "found": True,
            "site": {
                "site_id": site.id,
                "site_name": site.name,
                "module": site.module,
                "region": site.region,
                "status": site.status,
                "description": site.description,
                "latitude": float(site.latitude) if site.latitude is not None else None,
                "longitude": float(site.longitude) if site.longitude is not None else None,
            },
            "history": [
                {"score": float(h.score), "level": h.risk_level,
                 "assessed_at": h.assessed_at.isoformat() if h.assessed_at else None}
                for h in history
            ],
        }

    def _tool_rising(self, limit: int = 5) -> Dict[str, Any]:
        sites = self.db.query(MonitoredSite).all()
        rising = []
        for site in sites:
            t = risk_service.trend_for_site(self.db, site.id)
            if t["delta"] is not None and t["delta"] > 0:
                rising.append(
                    {"site_id": site.id, "site_name": site.name, "module": site.module,
                     "latest": t["latest"], "delta": t["delta"]}
                )
        rising.sort(key=lambda r: r["delta"], reverse=True)
        return {"rising": rising[:limit], "count": len(rising)}

    def _tool_optimize(self, budget: float) -> Dict[str, Any]:
        from app.modules.optimizer.solver import Candidate, optimize

        interventions = (
            self.db.query(Intervention, MonitoredSite)
            .join(MonitoredSite, Intervention.site_id == MonitoredSite.id)
            .filter(Intervention.status == "proposed")
            .all()
        )
        candidates = [
            Candidate(
                intervention_id=i.id, site_id=s.id, site_name=s.name, module=s.module,
                intervention_type=i.intervention_type, cost=float(i.cost),
                benefit_score=float(i.benefit_score),
                feasibility=float(i.feasibility or 0.5), urgency=float(i.urgency or 0.5),
            )
            for i, s in interventions
        ]
        result = optimize(candidates, budget)
        return {
            "solver_status": result.solver_status,
            "budget": result.budget,
            "total_cost": result.total_cost,
            "remaining": result.remaining_budget,
            "expected_benefit": result.expected_benefit,
            "selected": [
                {"site_id": c.site_id, "site_name": c.site_name, "module": c.module,
                 "type": c.intervention_type, "cost": c.cost, "benefit": c.effective_benefit}
                for c in result.selected
            ],
            "explanation": result.explanation,
        }

    def _tool_explain(self, site_id: int) -> Dict[str, Any]:
        site = self.db.get(MonitoredSite, site_id)
        if not site:
            return {"found": False}
        history = risk_service.score_history(self.db, site_id, limit=1)
        if not history:
            return {"found": True, "site_name": site.name, "explainable": False,
                    "message": "No risk assessment recorded yet for this site."}
        ra = history[0]
        return {
            "found": True,
            "explainable": True,
            "site_name": site.name,
            "module": site.module,
            "risk_level": ra.risk_level,
            "score": float(ra.score),
            "confidence": float(ra.evidence_confidence) if ra.evidence_confidence is not None else None,
            "factors": ra.factors or {},
            "model_version": ra.model_version,
            "assessed_at": ra.assessed_at.isoformat() if ra.assessed_at else None,
        }

    # ---------------------------------------------------------------- parsing
    def _detect_module(self, q: str, explicit: Optional[str]) -> Optional[str]:
        if explicit:
            return explicit
        if re.search(r"landfill|methane|gas|dump", q):
            return "methane"
        if re.search(r"groundwater|water|aquifer|well|nitrate|arsenic|fluoride|tds", q):
            return "aqua"
        if re.search(r"mining|mine|restoration|ndvi|vegetation|rehabilit", q):
            return "mine"
        return None

    def _detect_budget(self, q: str) -> Optional[float]:
        # Match "5 lakh", "50,00,000", "2 million", "₹10 crore", plain numbers
        m = re.search(r"(\d[\d,]*(?:\.\d+)?)\s*(crore|lakh|million|mn|k)?", q)
        if not m:
            return None
        value = float(m.group(1).replace(",", ""))
        unit = (m.group(2) or "").lower()
        if unit == "crore":
            value *= 10_000_000
        elif unit == "lakh":
            value *= 100_000
        elif unit in ("million", "mn"):
            value *= 1_000_000
        elif unit == "k":
            value *= 1_000
        return value

    def _detect_site(self, q: str) -> Optional[int]:
        m = re.search(r"(?:site|location)\s*#?\s*(\d+)", q)
        if m:
            return int(m.group(1))
        # Match by name fragment
        for site in self.db.query(MonitoredSite).all():
            if site.name.lower() in q.lower():
                return site.id
        return None

    # ------------------------------------------------------------------ query
    def query(self, q: str, module: Optional[str] = None, region: Optional[str] = None) -> AIQueryResponse:
        ql = q.lower().strip()
        module = self._detect_module(ql, module)
        tool_calls: List[AIToolCall] = []
        evidence: List[AIEvidence] = []
        recommendations: List[str] = []
        sites_out: List[Dict[str, Any]] = []

        if re.search(r"budget|within .* (cost|spend)|intervention plan|optimis|optimiz", ql):
            budget = self._detect_budget(ql)
            if budget is None:
                return AIQueryResponse(
                    answer="Tell me the available budget (e.g. 'What interventions fit within 5 lakh?') and I will optimise the intervention plan.",
                    intent="optimize_budget", tool_calls=[], limitations=LIMITATIONS,
                )
            res = self._tool_optimize(budget)
            tool_calls.append(AIToolCall(tool="optimize_budget", args={"budget": budget},
                                        result_summary=f"{len(res['selected'])} interventions selected"))
            lines = [f"With a budget of {budget:,.0f}, the OR-Tools optimizer selects {len(res['selected'])} interventions "
                     f"costing {res['total_cost']:,.0f} (remaining {res['remaining']:,.0f})."]
            for s in res["selected"][:8]:
                lines.append(f"- {s['site_name']} ({MODULE_NAMES.get(s['module'], s['module'])}): {s['type']} - cost {s['cost']:,.0f}, est. benefit {s['benefit']:.1f}")
            evidence.append(AIEvidence(label="Solver status", value=res["solver_status"]))
            evidence.append(AIEvidence(label="Expected benefit score", value=f"{res['expected_benefit']:.1f}"))
            recommendations.append("Review the selected plan in the Intervention Optimizer and adjust the budget slider.")
            return AIQueryResponse(
                answer="\n".join(lines), intent="optimize_budget", module=None, tool_calls=tool_calls,
                evidence=evidence, recommendations=recommendations, sites=res["selected"],
                limitations=LIMITATIONS + ["Benefit scores are estimates, not verified impact."],
            )

        if re.search(r"why|explain|reason", ql) and (self._detect_site(q) or module):
            site_id = self._detect_site(q)
            if site_id is None:
                top = self._tool_top_risk(module=module, limit=1)
                if top["rows"]:
                    site_id = top["rows"][0]["site_id"]
            if site_id is not None:
                res = self._tool_explain(site_id)
                tool_calls.append(AIToolCall(tool="explain_risk", args={"site_id": site_id}))
                if res.get("explainable"):
                    factors = res["factors"].get("factors", []) if isinstance(res["factors"], dict) else []
                    lines = [f"{res['site_name']} is classified **{res['risk_level']}** with a score of {res['score']:.1f}/100 "
                             f"(evidence confidence {res['confidence']})."]
                    for f in factors[:4]:
                        lines.append(f"- {f.get('explanation', f.get('factor'))}: contribution {f.get('contribution')} pts")
                    lines.append(f"Model: {res['model_version'] or 'n/a'}; assessed {res['assessed_at'] or 'n/a'}.")
                    evidence.append(AIEvidence(label="Risk score", value=f"{res['score']:.1f}/100", source="risk_assessments",
                                               observed_at=res["assessed_at"]))
                    recommendations.append("Verify with field sampling before committing major resources.")
                    return AIQueryResponse(
                        answer="\n".join(lines), intent="explain_risk", module=module,
                        tool_calls=tool_calls, evidence=evidence, recommendations=recommendations,
                        sites=[{"site_id": site_id, "site_name": res["site_name"]}],
                        limitations=LIMITATIONS,
                    )
                return AIQueryResponse(answer=res.get("message", "I could not find an assessment for that site."),
                                       intent="explain_risk", tool_calls=tool_calls, limitations=LIMITATIONS)

        if re.search(r"increas|rising|worse|worsening|emerging|trend", ql):
            res = self._tool_rising()
            tool_calls.append(AIToolCall(tool="rising_risks", result_summary=f"{res['count']} rising sites"))
            if not res["rising"]:
                return AIQueryResponse(answer="No sites currently show an increasing risk score between consecutive assessments.",
                                       intent="rising_risks", tool_calls=tool_calls, limitations=LIMITATIONS)
            lines = ["Sites with the largest increase in risk score:"]
            for r in res["rising"]:
                lines.append(f"- {r['site_name']} ({MODULE_NAMES.get(r['module'], r['module'])}): {r['latest']:.1f} ({r['delta']:+.1f})")
            sites_out = [{"site_id": r["site_id"], "site_name": r["site_name"], "module": r["module"]} for r in res["rising"]]
            return AIQueryResponse(answer="\n".join(lines), intent="rising_risks", tool_calls=tool_calls,
                                   evidence=[AIEvidence(label="Rising sites", value=str(res["count"]))],
                                   sites=sites_out, limitations=LIMITATIONS)

        if re.search(r"summary|overview|status|how many", ql) and not re.search(r"first|highest|top|priorit", ql):
            res = self._tool_module_summary(module=module)
            tool_calls.append(AIToolCall(tool="module_summary", args={"module": module}))
            lines = ["Environmental intelligence summary:"]
            for m, s in res["summary"].items():
                lines.append(f"- {MODULE_NAMES.get(m, m)}: {s['sites']} sites assessed, avg score {s['avg_score']}, "
                             f"max {s['max_score']}, critical {s['critical']}, high {s['high']}")
            evidence.append(AIEvidence(label="Sites assessed", value=str(res["total_sites"])))
            return AIQueryResponse(answer="\n".join(lines), intent="module_summary", module=module,
                                   tool_calls=tool_calls, evidence=evidence, limitations=LIMITATIONS)

        # Default: top risk ranking (covers "which location needs attention first")
        res = self._tool_top_risk(module=module, limit=5)
        tool_calls.append(AIToolCall(tool="top_risk_sites", args={"module": module}))
        if not res["rows"]:
            return AIQueryResponse(answer="No risk assessments are stored yet. Run the module analyses or seed the demo data.",
                                   intent="top_risk", tool_calls=tool_calls, limitations=LIMITATIONS)
        lines = ["Highest-priority locations by latest risk score:"]
        for r in res["rows"]:
            lines.append(f"- {r['site_name']} ({MODULE_NAMES.get(r['module'], r['module'])}, {r['region'] or 'region n/a'}): "
                         f"{r['risk_level']} - {r['score']:.1f}/100")
        top = res["rows"][0]
        recommendations.append(f"Start with {top['site_name']} - inspect evidence and plan a field verification.")
        sites_out = [{"site_id": r["site_id"], "site_name": r["site_name"], "module": r["module"],
                      "latitude": r["latitude"], "longitude": r["longitude"], "risk_level": r["risk_level"]}
                     for r in res["rows"]]
        evidence.append(AIEvidence(label="Sites considered", value=str(res["total_assessed"])))
        return AIQueryResponse(answer="\n".join(lines), intent="top_risk", module=module,
                               tool_calls=tool_calls, evidence=evidence, recommendations=recommendations,
                               sites=sites_out, limitations=LIMITATIONS)