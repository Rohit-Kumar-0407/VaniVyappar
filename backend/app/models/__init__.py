"""Import all models so they register on Base.metadata (Alembic autogenerate)."""

from app.models import (  # noqa: F401
    audit_log,
    business,
    commit,
    customer,
    delivery,
    delivery_item,
    inventory,
    order,
    order_item,
    parse_feedback,
    pending_action,
    product,
    product_unit,
    stock_movement,
    transcript,
    user,
)
