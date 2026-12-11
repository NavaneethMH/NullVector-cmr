"""OptimisationRun model — OR-Tools intervention optimisation results."""

from datetime import datetime
from typing import Any, Optional
from sqlalchemy import DateTime, Integer, Numeric, String, Text, func, Boolean
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class OptimisationRun(Base):
    __tablename__ = "optimisation_runs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    budget: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    total_cost: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    remaining_budget: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False, default=0)
    expected_benefit_score: Mapped[float] = mapped_column(Numeric(10, 3), nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(50), default="completed", nullable=False)  # completed | failed
    result: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)  # selected intervention ids, explanation
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    def __repr__(self) -> str:  # pragma: no cover
        return f"<OptimisationRun id={self.id} budget={self.budget} benefit={self.expected_benefit_score}>"