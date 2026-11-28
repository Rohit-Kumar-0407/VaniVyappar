"""Product unit conversion model (per-product, never global)."""

from uuid import UUID

from sqlalchemy import ForeignKey, Numeric, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ProductUnit(Base):
    """Conversion factor from a spoken unit to the product's base unit."""

    business_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("businesses.id"), nullable=False, index=True
    )
    product_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("products.id"), nullable=False, index=True
    )
    unit: Mapped[str] = mapped_column(nullable=False)
    factor_to_base: Mapped[float] = mapped_column(
        Numeric(18, 6), nullable=False
    )
