"""Delivery item model (supports partial delivery)."""

from uuid import UUID

from sqlalchemy import ForeignKey, Numeric, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class DeliveryItem(Base):
    """Quantity delivered for an order item."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    delivery_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("deliveries.id"), nullable=False, index=True
    )
    order_item_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("order_items.id"), nullable=False, index=True
    )
    quantity_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)

    delivery: Mapped["Delivery"] = relationship(back_populates="items")
    order_item: Mapped["OrderItem"] = relationship(back_populates="delivery_items")
