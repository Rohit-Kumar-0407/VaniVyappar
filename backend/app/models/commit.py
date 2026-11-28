"""Commit model - records applied/undone actions with idempotency."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import JSON, ForeignKey, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Commit(Base):
    """A committed (or undone) action with idempotency key per business."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    pending_action_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("pending_actions.id"), nullable=False, index=True
    )
    idempotency_key: Mapped[str] = mapped_column(nullable=False)
    status: Mapped[str] = mapped_column(nullable=False, default="applied")
    applied_at: Mapped[datetime | None] = mapped_column(nullable=True)
    undone_at: Mapped[datetime | None] = mapped_column(nullable=True)
    summary: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    __table_args__ = (
        UniqueConstraint(
            "idempotency_key", "business_id", name="uq_commits_idempotency_key_business"
        ),
    )
