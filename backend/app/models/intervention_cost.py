"""InterventionCost model — reference costs for intervention types."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class InterventionCost(Base):
    __tablename__ = "intervention_costs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    intervention_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    unit_cost: Mapped[float] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)
    source: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<InterventionCost id={self.id} type={self.intervention_type} cost={self.unit_cost}>"