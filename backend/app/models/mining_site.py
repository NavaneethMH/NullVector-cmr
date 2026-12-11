"""MiningSite model — MineRegen module."""

from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, ForeignKey, Integer, String, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class MiningSite(Base):
    __tablename__ = "mining_sites"

    id: Mapped[int] = mapped_column(ForeignKey("monitored_sites.id", ondelete="CASCADE"), primary_key=True)
    mine_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    commodity: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mining_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)  # opencast | underground | quarry
    site_status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)  # active | closed | rehabilitated
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    site = relationship("MonitoredSite", back_populates="mining")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<MiningSite id={self.id}>"