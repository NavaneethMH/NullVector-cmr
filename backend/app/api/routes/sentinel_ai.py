"""Sentinel AI endpoints."""

from typing import Any, Dict

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.intelligence.sentinel_ai import SentinelAI, LIMITATIONS
from app.schemas.sentinel_ai import AIQueryRequest, AIQueryResponse

router = APIRouter()


@router.post("/query", response_model=AIQueryResponse)
def query(payload: AIQueryRequest, db: Session = Depends(get_db)) -> AIQueryResponse:
    engine = SentinelAI(db)
    return engine.query(payload.query, module=payload.module, region=payload.region)


@router.get("/tools")
def tools(db: Session = Depends(get_db)) -> Dict[str, Any]:
    engine = SentinelAI(db)
    return {
        "engine": "local structured-query (rule-based fallback)",
        "llm_required": False,
        "tools": [{"name": t.name, "description": t.description} for t in engine.tools.values()],
        "limitations": LIMITATIONS,
    }