"""Pending action (draft) model - optimistic concurrency via version."""

from sqlalchemy import JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PendingAction(Base):
    """A draft action awaiting user confirmation."""

    payload: Mapped[dict] = mapped_column(JSON, nullable=False)  # ordered intents with field states
    summary: Mapped[str] = mapped_column(nullable=False)
    mode: Mapped[str] = mapped_column(nullable=False)  # short, large
    status: Mapped[str] = mapped_column(nullable=False, default="pending")  # pending, confirmed, rejected, expired
    auto_confirm_eligible: Mapped[bool] = mapped_column(nullable=False, default=False)
    transcript_id: Mapped[str | None] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    version: Mapped[int] = mapped_column(nullable=False, default=1)  # optimistic concurrency
    expires_at: Mapped[str | None] = mapped_column(nullable=True)
