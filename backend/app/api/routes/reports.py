"""Report generation endpoints."""

import os
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.report import Report
from app.services import report_service

router = APIRouter()


class ReportRequest(BaseModel):
    site_id: Optional[int] = None
    title: Optional[str] = None
    format: str = Field("html", pattern="^(html|csv|pdf)$")


@router.post("/generate")
def generate(payload: ReportRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    data = report_service.build_report_data(db, payload.site_id)
    title = payload.title or f"Environmental Intelligence Report - {data['scope']}"
    out_dir = report_service._ensure_dir()
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in title)[:60]

    if payload.format == "csv":
        content = report_service.render_csv(data)
        path = os.path.join(out_dir, f"{safe}_{stamp}.csv")
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(content)
        media = "text/csv"
    elif payload.format == "pdf":
        pdf_bytes = report_service.try_render_pdf(data, title)
        if pdf_bytes is None:
            raise HTTPException(
                status_code=501,
                detail="PDF renderer (fpdf2) is not installed. Use format=html and print to PDF, or install fpdf2.",
            )
        path = os.path.join(out_dir, f"{safe}_{stamp}.pdf")
        with open(path, "wb") as f:
            f.write(pdf_bytes)
        media = "application/pdf"
    else:
        content = report_service.render_html(data, title)
        path = os.path.join(out_dir, f"{safe}_{stamp}.html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        media = "text/html"

    report = Report(site_id=payload.site_id, title=title, report_type="executive",
                    format=payload.format, file_path=path)
    db.add(report)
    db.commit()
    db.refresh(report)
    return {
        "id": report.id, "title": report.title, "format": report.format,
        "file_path": report.file_path, "media_type": media,
        "generated_at": report.generated_at.isoformat() if report.generated_at else None,
        "download_url": f"/api/v1/reports/{report.id}/download",
        "summary": data["executive_summary"],
    }


@router.get("")
def list_reports(db: Session = Depends(get_db)) -> List[Dict[str, Any]]:
    rows = db.query(Report).order_by(Report.generated_at.desc()).limit(50).all()
    return [
        {"id": r.id, "title": r.title, "format": r.format, "report_type": r.report_type,
         "site_id": r.site_id, "generated_at": r.generated_at.isoformat() if r.generated_at else None,
         "download_url": f"/api/v1/reports/{r.id}/download"}
        for r in rows
    ]


@router.get("/{report_id}/download")
def download(report_id: int, db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report or not report.file_path or not os.path.exists(report.file_path):
        raise HTTPException(status_code=404, detail="Report file not found")
    if report.format == "html":
        with open(report.file_path, encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    media = {"csv": "text/csv", "pdf": "application/pdf"}.get(report.format, "application/octet-stream")
    return FileResponse(report.file_path, media_type=media, filename=os.path.basename(report.file_path))