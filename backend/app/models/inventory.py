"""Inventory model - one row per product per business."""

from sqlalchemy import Numeric
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Inventory(Base):
    """Current stock for a product. available = on_hand - reserved (computed)."""

    product_id: Mapped[str] = mapped_column(nullable=False, index=True, unique=True)
    on_hand: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)
    reserved: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)
