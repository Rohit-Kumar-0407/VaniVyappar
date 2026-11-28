"""Order item model."""

from uuid import UUID

from sqlalchemy import ForeignKey, Numeric, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class OrderItem(Base):
    """A line item within an order."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    order_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("orders.id"), nullable=False, index=True
    )
    product_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), nullable=False, index=True
    )
    quantity: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    unit: Mapped[str] = mapped_column(nullable=False)
    quantity_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reserved_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)
    backordered_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)

    order: Mapped["Order"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()
    delivery_items: Mapped[list["DeliveryItem"]] = relationship(
        back_populates="order_item", cascade="all, delete-orphan"
    )
