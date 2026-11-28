"""User model."""

from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class User(Base):
    """App user, business-scoped."""

    name: Mapped[str] = mapped_column(nullable=False)
    phone: Mapped[str] = mapped_column(nullable=False, index=True)
    pin_hash: Mapped[str] = mapped_column(nullable=False)
    role: Mapped[str] = mapped_column(nullable=False, default="owner")
    active: Mapped[bool] = mapped_column(nullable=False, default=True)
