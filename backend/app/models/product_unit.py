"""Product unit conversion model (per-product, never global)."""

from sqlalchemy import Numeric
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ProductUnit(Base):
    """Conversion factor from a spoken unit to the product's base unit."""

    product_id: Mapped[str] = mapped_column(nullable=False, index=True)
    unit: Mapped[str] = mapped_column(nullable=False)
    factor_to_base: Mapped[float] = mapped_column(
        Numeric(18, 6), nullable=False
    )
