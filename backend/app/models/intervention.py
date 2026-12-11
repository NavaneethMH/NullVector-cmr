"""Intervention model — recommended mitigation / restoration actions."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Intervention(Base):
    __tablename__ = "interventions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    site_id: Mapped[int] = mapped_column(
        ForeignKey("monitored_sites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    intervention_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cost: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    benefit_score: Mapped[float] = mapped_column(Numeric(6, 3), nullable=False)  # estimated, not verified
    feasibility: Mapped[Optional[float]] = mapped_column(Numeric(5, 4), nullable=True)  # 0..1
    urgency: Mapped[Optional[float]] = mapped_column(Numeric(5, 4), nullable=True)  # 0..1
    status: Mapped[str] = mapped_column(String(50), default="proposed", nullable=False)  # proposed | approved | completed | rejected
    priority_rank: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="interventions")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<Intervention id={self.id} type={self.intervention_type} cost={self.cost}>"