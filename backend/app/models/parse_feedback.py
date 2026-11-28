"""Parse feedback - future training signal, tenant-private."""

from uuid import UUID

from sqlalchemy import JSON, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ParseFeedback(Base):
    """Model output vs what the user finally submitted. Collection only."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    pending_action_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("pending_actions.id"), nullable=False, index=True
    )
    model_version: Mapped[str] = mapped_column(nullable=False)
    model_output: Mapped[dict] = mapped_column(JSON, nullable=False)
    submitted: Mapped[dict] = mapped_column(JSON, nullable=False)
