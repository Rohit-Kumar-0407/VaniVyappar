"""Transcript model (audio deleted after transcription)."""

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Transcript(Base):
    """Speech-to-text result. Audio ref is null by default; audio deleted after transcription."""

    text_raw: Mapped[str] = mapped_column(nullable=False)
    text_edited: Mapped[str | None] = mapped_column(nullable=True)
    language: Mapped[str] = mapped_column(nullable=False)
    stt_provider: Mapped[str] = mapped_column(nullable=False, default="wispr_flow")
    confidence: Mapped[float | None] = mapped_column(nullable=True)
    audio_seconds: Mapped[float | None] = mapped_column(nullable=True)
    audio_ref: Mapped[str | None] = mapped_column(nullable=True)
