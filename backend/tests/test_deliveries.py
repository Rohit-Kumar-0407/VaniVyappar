"""Unit tests for delivery service (DB-backed)."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

from app.models.customer import Customer
from app.models.delivery_item import DeliveryItem
from app.models.inventory import Inventory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.product import Product
from app.services.deliveries import (
    create_delivery,
    list_deliveries,
    mark_delivery_done,
    mark_delivery_missed,
)


def _seed_order_with_item(db, business_id):
    cust = Customer(id=uuid4(), business_id=business_id, name="Rahul Traders",
                    aliases=[], name_key="rahul_traders", phone="9999999999")
    prod = Product(id=uuid4(), business_id=business_id, name="Oil 1L", aliases=[], name_key="oil_1l",
                   variant="1L", brand="F", base_unit="packet", sku="OIL-1L", reorder_level=Decimal("10"))
    db.add_all([cust, prod])
    db.add(Inventory(id=uuid4(), business_id=business_id, product_id=prod.id,
                     on_hand=Decimal("100"), reserved=Decimal("0")))
    db.flush()
    order = Order(id=uuid4(), business_id=business_id, customer_id=cust.id,
                  status="confirmed", created_via="voice")
    db.add(order)
    db.flush()
    item = OrderItem(id=uuid4(), business_id=business_id, order_id=order.id,
                     product_id=prod.id, quantity=Decimal("30"), unit="packet",
                     quantity_base=Decimal("30"), reserved_base=Decimal("30"),
                     backordered_base=Decimal("0"))
    db.add(item)
    db.flush()
    # reserve 30 on inventory
    inv = db.query(Inventory).filter(Inventory.product_id == prod.id).first()
    inv.reserved = Decimal("30")
    db.flush()
    return order, item, inv


def test_create_and_list_deliveries(db, business_id):
    order, item, inv = _seed_order_with_item(db, business_id)
    when = datetime.now(UTC) + timedelta(days=1)
    d = create_delivery(db, business_id, order.id, when.isoformat())
    db.add(DeliveryItem(id=uuid4(), business_id=business_id, delivery_id=d.id,
                        order_item_id=item.id, quantity_base=Decimal("30")))
    db.flush()
    deliveries = list_deliveries(db, business_id)
    assert len(deliveries) == 1
    assert deliveries[0].status == "scheduled"


def test_mark_delivery_done_full(db, business_id):
    order, item, inv = _seed_order_with_item(db, business_id)
    when = datetime.now(UTC) + timedelta(days=1)
    d = create_delivery(db, business_id, order.id, when.isoformat())
    db.add(DeliveryItem(id=uuid4(), business_id=business_id, delivery_id=d.id,
                        order_item_id=item.id, quantity_base=Decimal("30")))
    db.flush()
    mark_delivery_done(db, business_id, d.id, {item.id: Decimal("30")}, actor="owner")
    # on_hand 100-30=70, reserved 30-30=0
    assert float(inv.on_hand) == 70.0
    assert float(inv.reserved) == 0.0
    assert d.status == "done"
    assert order.status == "fulfilled"


def test_mark_delivery_done_partial(db, business_id):
    order, item, inv = _seed_order_with_item(db, business_id)
    when = datetime.now(UTC) + timedelta(days=1)
    d = create_delivery(db, business_id, order.id, when.isoformat())
    db.add(DeliveryItem(id=uuid4(), business_id=business_id, delivery_id=d.id,
                        order_item_id=item.id, quantity_base=Decimal("30")))
    db.flush()
    mark_delivery_done(db, business_id, d.id, {item.id: Decimal("10")}, actor="owner")
    # on_hand 100-10=90, reserved 30-10=20
    assert float(inv.on_hand) == 90.0
    assert float(inv.reserved) == 20.0
    assert order.status == "partially_fulfilled"


def test_mark_delivery_missed(db, business_id):
    order, item, inv = _seed_order_with_item(db, business_id)
    d = create_delivery(db, business_id, order.id, datetime.now(UTC).isoformat())
    mark_delivery_missed(db, business_id, d.id)
    assert d.status == "missed"
