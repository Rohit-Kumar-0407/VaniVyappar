"""Transcript model (audio deleted after transcription)."""

from uuid import UUID

from sqlalchemy import ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Transcript(Base):
    """Speech-to-text result. Audio ref is null by default; audio deleted after transcription."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    text_raw: Mapped[str] = mapped_column(nullable=False)
    text_edited: Mapped[str | None] = mapped_column(nullable=True)
    language: Mapped[str] = mapped_column(nullable=False)
    stt_provider: Mapped[str] = mapped_column(nullable=False, default="wispr_flow")
    confidence: Mapped[float | None] = mapped_column(nullable=True)
    audio_seconds: Mapped[float | None] = mapped_column(nullable=True)
    audio_ref: Mapped[str | None] = mapped_column(nullable=True)
