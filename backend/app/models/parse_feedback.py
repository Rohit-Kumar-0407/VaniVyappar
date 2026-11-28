"""Parse feedback - future training signal, tenant-private."""

from sqlalchemy import JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ParseFeedback(Base):
    """Model output vs what the user finally submitted. Collection only."""

    pending_action_id: Mapped[str] = mapped_column(
        UUID(as_uuid=True), nullable=False, index=True
    )
    model_version: Mapped[str] = mapped_column(nullable=False)
    model_output: Mapped[dict] = mapped_column(JSON, nullable=False)
    submitted: Mapped[dict] = mapped_column(JSON, nullable=False)
