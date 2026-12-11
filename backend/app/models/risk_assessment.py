"""RiskAssessment model — unified risk scoring across modules."""

from datetime import datetime
from typing import Any, Optional
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    site_id: Mapped[int] = mapped_column(
        ForeignKey("monitored_sites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    module: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    risk_level: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # low | medium | high | critical
    score: Mapped[float] = mapped_column(Numeric(6, 3), nullable=False)  # 0..100
    factors: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)  # transparent scoring factors
    evidence_confidence: Mapped[Optional[float]] = mapped_column(Numeric(5, 4), nullable=True)  # 0..1
    model_version: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    assessed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="risk_assessments")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<RiskAssessment id={self.id} level={self.risk_level} score={self.score}>"