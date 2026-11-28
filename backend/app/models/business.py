"""Business model."""

from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Business(Base):
    """A business (tenant). Every entity is scoped to a business_id."""

    name: Mapped[str] = mapped_column(nullable=False)
    timezone: Mapped[str] = mapped_column(nullable=False, default="Asia/Kolkata")
    settings: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
