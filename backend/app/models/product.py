"""Product model."""

from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Product(Base):
    """A product sold/stocked by a business."""

    name: Mapped[str] = mapped_column(nullable=False)
    aliases: Mapped[list[str]] = mapped_column(
        ARRAY(String), nullable=False, default=list
    )
    name_key: Mapped[str] = mapped_column(nullable=False, index=True)
    variant: Mapped[str | None] = mapped_column(nullable=True)
    brand: Mapped[str | None] = mapped_column(nullable=True)
    base_unit: Mapped[str] = mapped_column(nullable=False)
    sku: Mapped[str] = mapped_column(nullable=False, index=True)
    reorder_level: Mapped[float] = mapped_column(nullable=False, default=0.0)
