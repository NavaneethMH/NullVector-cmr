"""Report generation service.

Generates professional environmental intelligence reports as HTML and CSV.
PDF is produced when fpdf2 is installed (optional); otherwise the HTML report
can be printed to PDF from the browser. All figures state their provenance.
"""

import csv
import io
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import PROJECT_ROOT
from app.models.monitored_site import MonitoredSite
from app.services import risk_service

REPORTS_DIR = str(PROJECT_ROOT / "reports")


def _ensure_dir() -> str:
    os.makedirs(REPORTS_DIR, exist_ok=True)
    return REPORTS_DIR


def _site_context(db: Session, site_id: Optional[int]) -> Dict[str, Any]:
    if site_id is not None:
        site = db.get(MonitoredSite, site_id)
        if site:
            rows = risk_service.score_history(db, site_id, limit=1)
            ra = rows[0] if rows else None
            return {
                "sites": [{
                    "id": site.id, "name": site.name, "module": site.module,
                    "region": site.region,
                    "latitude": float(site.latitude) if site.latitude is not None else None,
                    "longitude": float(site.longitude) if site.longitude is not None else None,
                    "risk_level": ra.risk_level if ra else "unassessed",
                    "score": float(ra.score) if ra else None,
                    "confidence": float(ra.evidence_confidence) if ra and ra.evidence_confidence is not None else None,
                    "factors": ra.factors if ra else None,
                    "assessed_at": ra.assessed_at.isoformat() if ra else None,
                    "model_version": ra.model_version if ra else None,
                }],
                "scope": f"Site: {site.name}",
            }
    latest = risk_service.latest_per_site(db)
    latest.sort(key=lambda t: float(t[1].score), reverse=True)
    sites = [{
        "id": s.id, "name": s.name, "module": s.module, "region": s.region,
        "latitude": float(s.latitude) if s.latitude is not None else None,
        "longitude": float(s.longitude) if s.longitude is not None else None,
        "risk_level": ra.risk_level, "score": float(ra.score),
        "confidence": float(ra.evidence_confidence) if ra.evidence_confidence is not None else None,
        "assessed_at": ra.assessed_at.isoformat() if ra.assessed_at else None,
        "model_version": ra.model_version,
    } for s, ra in latest]
    return {"sites": sites, "scope": "All monitored sites"}


def build_report_data(db: Session, site_id: Optional[int] = None) -> Dict[str, Any]:
    ctx = _site_context(db, site_id)
    sites = ctx["sites"]
    by_module: Dict[str, int] = {}
    for s in sites:
        by_module[s["module"]] = by_module.get(s["module"], 0) + 1
    critical = [s for s in sites if s.get("risk_level") in ("critical", "high")]
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": ctx["scope"],
        "executive_summary": (
            f"TerraSentinel assessed {len(sites)} monitored sites across "
            f"{len(by_module)} environmental modules; {len(critical)} are currently high or critical risk. "
            "All risk scores are model estimates with recorded confidence and are not laboratory-confirmed measurements."
        ),
        "module_breakdown": by_module,
        "sites": sites,
        "data_sources": [
            "Demo datasets (synthetic, clearly labelled) - offline demonstration",
            "Designed for ingestion of NASA Earthdata, Copernicus Sentinel, CGWB, India-WRIS when available",
        ],
        "limitations": [
            "Model predictions are estimates, not measurements.",
            "Synthetic demo observations are labelled and must not be treated as real environmental data.",
            "Satellite methane instruments cannot resolve individual landfill plumes at native resolution.",
            "Groundwater predictions require laboratory confirmation.",
            "Spectral vegetation indices do not prove ecological recovery.",
        ],
    }


def render_html(data: Dict[str, Any], title: str) -> str:
    rows = "".join(
        f"<tr><td>{s['name']}</td><td>{s['module']}</td><td>{s.get('region') or '-'}</td>"
        f"<td>{s.get('risk_level')}</td><td>{s.get('score') if s.get('score') is not None else '-'}</td>"
        f"<td>{s.get('confidence') if s.get('confidence') is not None else '-'}</td>"
        f"<td>{s.get('assessed_at') or '-'}</td></tr>"
        for s in data["sites"]
    )
    limitations = "".join(f"<li>{l}</li>" for l in data["limitations"])
    sources = "".join(f"<li>{s}</li>" for s in data["data_sources"])
    module_rows = "".join(f"<li>{k}: {v} sites</li>" for k, v in data["module_breakdown"].items())
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<style>
  body {{ font-family: 'Segoe UI', Arial, sans-serif; color:#0f172a; margin: 40px; }}
  h1 {{ color:#065f46; border-bottom: 3px solid #10b981; padding-bottom: 8px; }}
  h2 {{ color:#0f766e; margin-top: 28px; }}
  .meta {{ color:#475569; font-size: 13px; }}
  table {{ border-collapse: collapse; width: 100%; margin-top: 12px; font-size: 13px; }}
  th {{ background:#064e3b; color:#ecfdf5; text-align:left; padding:8px; }}
  td {{ border-bottom:1px solid #cbd5e1; padding:7px; }}
  tr:nth-child(even) td {{ background:#f0fdf4; }}
  .callout {{ background:#ecfeff; border-left: 4px solid #06b6d4; padding: 10px 14px; margin: 16px 0; }}
</style></head>
<body>
  <h1>TerraSentinel Environmental Intelligence Report</h1>
  <p class="meta"><strong>{title}</strong> &middot; Scope: {data['scope']} &middot; Generated: {data['generated_at']}</p>
  <div class="callout">Detect. Predict. Protect. Restore.</div>
  <h2>Executive Summary</h2>
  <p>{data['executive_summary']}</p>
  <h2>Module Coverage</h2><ul>{module_rows}</ul>
  <h2>Site Risk Table</h2>
  <table><thead><tr><th>Site</th><th>Module</th><th>Region</th><th>Risk level</th><th>Score</th><th>Confidence</th><th>Assessed</th></tr></thead>
  <tbody>{rows}</tbody></table>
  <h2>Data Sources &amp; Attribution</h2><ul>{sources}</ul>
  <h2>Limitations</h2><ul>{limitations}</ul>
  <p class="meta">Generated by TerraSentinel. Risk scores are model estimates, not verified measurements.</p>
</body></html>"""


def render_csv(data: Dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["site_id", "name", "module", "region", "latitude", "longitude",
                     "risk_level", "score", "confidence", "assessed_at", "model_version"])
    for s in data["sites"]:
        writer.writerow([s["id"], s["name"], s["module"], s.get("region"), s.get("latitude"),
                         s.get("longitude"), s.get("risk_level"), s.get("score"),
                         s.get("confidence"), s.get("assessed_at"), s.get("model_version")])
    return buf.getvalue()


def try_render_pdf(data: Dict[str, Any], title: str) -> Optional[bytes]:
    """Render a simple PDF with fpdf2 if available; returns None otherwise."""
    try:
        from fpdf import FPDF
    except Exception:
        return None
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    def safe(text: str) -> str:
        return text.encode("latin-1", "replace").decode("latin-1")

    def paragraph(text: str, size: int = 10, bold: bool = False) -> None:
        pdf.set_font("Helvetica", "B" if bold else "", size)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(0, 5, safe(text), new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, "TerraSentinel Environmental Intelligence Report", new_x="LMARGIN", new_y="NEXT")
    paragraph(f"{title} | Scope: {data['scope']} | Generated: {data['generated_at']}", size=9)
    pdf.ln(3)
    paragraph("Executive Summary", size=12, bold=True)
    paragraph(data["executive_summary"])
    pdf.ln(2)
    paragraph("Sites", size=12, bold=True)
    for s in data["sites"][:40]:
        paragraph(
            f"{s['name']} [{s['module']}] - {s.get('risk_level')} - "
            f"score {s.get('score')} - confidence {s.get('confidence')}",
            size=9,
        )
    pdf.ln(2)
    paragraph("Data Sources", size=12, bold=True)
    for source in data["data_sources"]:
        paragraph("- " + source, size=9)
    pdf.ln(2)
    paragraph("Limitations", size=12, bold=True)
    for limitation in data["limitations"]:
        paragraph("- " + limitation, size=9)
    return bytes(pdf.output())