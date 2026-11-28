"""Order item model."""

from sqlalchemy import Numeric
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class OrderItem(Base):
    """A line item within an order."""

    order_id: Mapped[str] = mapped_column(nullable=False, index=True)
    product_id: Mapped[str] = mapped_column(nullable=False, index=True)
    quantity: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    unit: Mapped[str] = mapped_column(nullable=False)  # as spoken
    quantity_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False)
    reserved_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)
    backordered_base: Mapped[float] = mapped_column(Numeric(18, 6), nullable=False, default=0)

    order: Mapped["Order"] = relationship(back_populates="items")
    delivery_items: Mapped[list["DeliveryItem"]] = relationship(
        back_populates="order_item", cascade="all, delete-orphan"
    )
