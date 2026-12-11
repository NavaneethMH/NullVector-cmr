"""Schemas for Sentinel AI queries."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AIQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=2000)
    module: Optional[str] = Field(None, pattern="^(methane|aqua|mine)$")
    region: Optional[str] = None


class AIToolCall(BaseModel):
    tool: str
    args: Dict[str, Any] = {}
    result_summary: Optional[str] = None


class AIEvidence(BaseModel):
    label: str
    value: str
    source: Optional[str] = None
    observed_at: Optional[str] = None


class AIQueryResponse(BaseModel):
    answer: str
    intent: str
    module: Optional[str] = None
    tool_calls: List[AIToolCall] = []
    evidence: List[AIEvidence] = []
    recommendations: List[str] = []
    sites: List[Dict[str, Any]] = []
    limitations: List[str] = []
    llm_used: bool = False
    fallback_engine: str = "local_structured_query"