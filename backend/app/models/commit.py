"""Commit model - records applied/undone actions with idempotency."""

from sqlalchemy import JSON, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Commit(Base):
    """A committed (or undone) action with idempotency key per business."""

    business_id: Mapped[Uuid] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    pending_action_id: Mapped[Uuid] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("pending_actions.id"), nullable=False, index=True
    )
    idempotency_key: Mapped[str] = mapped_column(nullable=False)
    status: Mapped[str] = mapped_column(nullable=False, default="applied")
    applied_at: Mapped[str | None] = mapped_column(nullable=True)
    undone_at: Mapped[str | None] = mapped_column(nullable=True)
    summary: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
