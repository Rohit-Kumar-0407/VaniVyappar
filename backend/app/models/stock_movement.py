"""Append-only stock movement ledger."""

from uuid import UUID

from sqlalchemy import ForeignKey, Numeric, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class StockMovement(Base):
    """Append-only ledger of every stock change. Never deleted."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    product_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), nullable=False, index=True
    )
    on_hand_delta: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reserved_delta: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reason: Mapped[str] = mapped_column(nullable=False)
    commit_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("commits.id"), nullable=True, index=True
    )
    ref_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), nullable=True, index=True
    )
    actor: Mapped[str | None] = mapped_column(nullable=True)
    occurred_at: Mapped[str] = mapped_column(nullable=False)
