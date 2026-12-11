"""ModelPrediction model — records ML predictions with versioning."""

from datetime import datetime
from typing import Any, Optional
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, func, Boolean
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class ModelPrediction(Base):
    __tablename__ = "model_predictions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    site_id: Mapped[int] = mapped_column(
        ForeignKey("monitored_sites.id", ondelete="CASCADE"), nullable=False, index=True
    )
    module: Mapped[str] = mapped_column(String(50), nullable=False, index=True)  # methane | aqua | mine
    model_name: Mapped[str] = mapped_column(String(100), nullable=False)  # xgboost | random-forest | ...
    model_version: Mapped[str] = mapped_column(String(100), nullable=False)
    prediction_type: Mapped[str] = mapped_column(String(100), nullable=False)  # risk | classification | regression
    prediction_value: Mapped[Optional[float]] = mapped_column(Numeric(14, 6), nullable=True)
    confidence: Mapped[Optional[float]] = mapped_column(Numeric(5, 4), nullable=True)  # 0..1
    inputs: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)  # input features used
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="predictions")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<ModelPrediction id={self.id} module={self.module} model={self.model_name}>"