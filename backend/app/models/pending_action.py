"""Pending action (draft) model - optimistic concurrency via version."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class PendingAction(Base):
    """A draft action awaiting user confirmation."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    payload: Mapped[dict] = mapped_column(JSON, nullable=False)
    summary: Mapped[str] = mapped_column(nullable=False)
    mode: Mapped[str] = mapped_column(nullable=False)  # short, large
    status: Mapped[str] = mapped_column(nullable=False, default="pending")
    auto_confirm_eligible: Mapped[bool] = mapped_column(nullable=False, default=False)
    transcript_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("transcripts.id"), nullable=True, index=True
    )
    version: Mapped[int] = mapped_column(nullable=False, default=1)
    expires_at: Mapped[datetime | None] = mapped_column(nullable=True)
