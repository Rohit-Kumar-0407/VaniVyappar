"""Delivery model."""

from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Delivery(Base):
    """A scheduled delivery for an order."""

    order_id: Mapped[str] = mapped_column(nullable=False, index=True)
    scheduled_for: Mapped[str] = mapped_column(nullable=False)  # timestamptz stored as string
    window_end: Mapped[str | None] = mapped_column(nullable=True)
    status: Mapped[str] = mapped_column(nullable=False, default="scheduled")  # scheduled, done, missed, cancelled
    notes: Mapped[str | None] = mapped_column(nullable=True)

    order: Mapped["Order"] = relationship(back_populates="deliveries")
    items: Mapped[list["DeliveryItem"]] = relationship(
        back_populates="delivery", cascade="all, delete-orphan"
    )
