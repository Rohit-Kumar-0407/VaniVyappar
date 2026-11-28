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
from app.models.audit_log import AuditLog
from app.models.business import Business
from app.models.commit import Commit
from app.models.customer import Customer
from app.models.delivery import Delivery
from app.models.delivery_item import DeliveryItem
from app.models.inventory import Inventory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.parse_feedback import ParseFeedback
from app.models.pending_action import PendingAction
from app.models.product import Product
from app.models.product_unit import ProductUnit
from app.models.stock_movement import StockMovement
from app.models.transcript import Transcript
from app.models.user import User

__all__ = [
    "AuditLog", "Business", "Commit", "Customer", "Delivery", "DeliveryItem",
    "Inventory", "Order", "OrderItem", "ParseFeedback", "PendingAction",
    "Product", "ProductUnit", "StockMovement", "Transcript", "User",
]
