"""Order model (confirmed orders only; drafts live in pending_actions)."""

from uuid import UUID

from sqlalchemy import ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Order(Base):
    """A confirmed customer order."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    customer_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("customers.id"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        nullable=False, default="confirmed"
    )  # confirmed, partially_fulfilled, fulfilled, cancelled
    created_via: Mapped[str] = mapped_column(nullable=False, default="voice")

    customer: Mapped["Customer"] = relationship()
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
    deliveries: Mapped[list["Delivery"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
