"""Audit log - every change is auditable."""

from uuid import UUID

from sqlalchemy import JSON, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AuditLog(Base):
    """Immutable audit record for every entity change."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    commit_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("commits.id"), nullable=True, index=True
    )
    actor: Mapped[str | None] = mapped_column(nullable=True)
    action: Mapped[str] = mapped_column(nullable=False)
    entity_type: Mapped[str] = mapped_column(nullable=False)
    entity_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), nullable=True, index=True
    )
    before: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    after: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    pending_action_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("pending_actions.id"), nullable=True, index=True
    )
    transcript_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("transcripts.id"), nullable=True, index=True
    )
