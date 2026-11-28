"""Commit model - records applied/undone actions with idempotency."""

from sqlalchemy import JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Commit(Base):
    """A committed (or undone) action with idempotency key per business."""

    pending_action_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True), nullable=False, index=True
    )
    idempotency_key: Mapped[str] = mapped_column(nullable=False, unique=True)
    status: Mapped[str] = mapped_column(nullable=False, default="applied")  # applied, undone
    applied_at: Mapped[str | None] = mapped_column(nullable=True)
    undone_at: Mapped[str | None] = mapped_column(nullable=True)
    summary: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)  # before/after per change
