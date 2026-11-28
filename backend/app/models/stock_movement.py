"""Append-only stock movement ledger."""

from sqlalchemy import Numeric
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class StockMovement(Base):
    """Append-only ledger of every stock change. Never deleted."""

    product_id: Mapped[str] = mapped_column(nullable=False, index=True)
    on_hand_delta: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reserved_delta: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reason: Mapped[str] = mapped_column(nullable=False)  # opening, purchase, sale, reservation, release, adjustment, undo
    commit_id: Mapped[str | None] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    ref_id: Mapped[str | None] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    actor: Mapped[str | None] = mapped_column(nullable=True)
    occurred_at: Mapped[str] = mapped_column(nullable=False)
