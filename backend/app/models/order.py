"""Order model (confirmed orders only; drafts live in pending_actions)."""

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Order(Base):
    """A confirmed customer order."""

    customer_id: Mapped[str] = mapped_column(nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        nullable=False, default="confirmed"
    )  # confirmed, partially_fulfilled, fulfilled, cancelled
    created_via: Mapped[str] = mapped_column(nullable=False, default="voice")

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
    deliveries: Mapped[list["Delivery"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
