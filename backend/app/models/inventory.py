"""Inventory model - one row per product per business."""

from uuid import UUID

from sqlalchemy import ForeignKey, Numeric, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Inventory(Base):
    """Current stock for a product. available = on_hand - reserved (computed)."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    product_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), nullable=False, index=True, unique=True
    )
    on_hand: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)
    reserved: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)

    product: Mapped["Product"] = relationship()
