"""Product model."""

from uuid import UUID

from sqlalchemy import JSON, ForeignKey, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Product(Base):
    """A product sold/stocked by a business."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(nullable=False)
    aliases: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list
    )
    name_key: Mapped[str] = mapped_column(nullable=False, index=True)
    variant: Mapped[str | None] = mapped_column(nullable=True)
    brand: Mapped[str | None] = mapped_column(nullable=True)
    base_unit: Mapped[str] = mapped_column(nullable=False)
    sku: Mapped[str] = mapped_column(nullable=False, index=True)
    reorder_level: Mapped[float] = mapped_column(nullable=False, default=0.0)
