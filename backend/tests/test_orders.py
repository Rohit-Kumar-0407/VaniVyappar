"""Unit tests for order service: reservation, backorder, cancel, fulfil (DB-backed)."""

from decimal import Decimal
from uuid import uuid4

from app.models.customer import Customer
from app.models.inventory import Inventory
from app.models.product import Product
from app.services.orders import cancel_order, create_order, fulfill_line


def _seed(db, business_id):
    cust = Customer(id=uuid4(), business_id=business_id, name="Rahul Traders",
                    aliases=[], name_key="rahul_traders", phone="9999999999")
    p1 = Product(id=uuid4(), business_id=business_id, name="Oil 1L", aliases=[], name_key="oil_1l",
                 variant="1L", brand="F", base_unit="packet", sku="OIL-1L", reorder_level=Decimal("10"))
    p2 = Product(id=uuid4(), business_id=business_id, name="Oil 5L", aliases=[], name_key="oil_5l",
                 variant="5L", brand="F", base_unit="packet", sku="OIL-5L", reorder_level=Decimal("5"))
    db.add_all([cust, p1, p2])
    db.add_all([
        Inventory(id=uuid4(), business_id=business_id, product_id=p1.id, on_hand=Decimal("100"), reserved=Decimal("0")),
        Inventory(id=uuid4(), business_id=business_id, product_id=p2.id, on_hand=Decimal("20"), reserved=Decimal("0")),
    ])
    db.flush()
    return cust.id, p1.id, p2.id


def test_create_order_reserves_stock(db, business_id):
    cust, p1, p2 = _seed(db, business_id)
    order = create_order(
        db, business_id, cust,
        [{"product_id": p1, "quantity_base": Decimal("30"), "unit": "packet"}],
        actor="owner",
    )
    assert order.status == "confirmed"
    # inventory row now reserved 30
    row = (
        db.query(Inventory).filter(Inventory.product_id == p1).first()
    )
    assert row.reserved == Decimal("30")
    assert row.on_hand == Decimal("100")
    assert row.on_hand - row.reserved == Decimal("70")
    item = order.items[0]
    assert item.reserved_base == Decimal("30")
    assert item.backordered_base == Decimal("0")


def test_create_order_backorders_shortfall(db, business_id):
    cust, p1, p2 = _seed(db, business_id)
    # only 20 available of p2
    order = create_order(
        db, business_id, cust,
        [{"product_id": p2, "quantity_base": Decimal("30"), "unit": "packet"}],
        actor="owner",
    )
    item = order.items[0]
    assert item.reserved_base == Decimal("20")
    assert item.backordered_base == Decimal("10")


def test_cancel_order_releases_reservation(db, business_id):
    cust, p1, p2 = _seed(db, business_id)
    order = create_order(
        db, business_id, cust,
        [{"product_id": p1, "quantity_base": Decimal("30"), "unit": "packet"}],
        actor="owner",
    )
    cancel_order(db, business_id, order.id, actor="owner")
    row = db.query(Inventory).filter(Inventory.product_id == p1).first()
    assert row.reserved == Decimal("0")
    assert order.status == "cancelled"


def test_fulfill_line_converts_reservation_to_sale(db, business_id):
    cust, p1, p2 = _seed(db, business_id)
    order = create_order(
        db, business_id, cust,
        [{"product_id": p1, "quantity_base": Decimal("30"), "unit": "packet"}],
        actor="owner",
    )
    item = order.items[0]
    fulfill_line(db, business_id, item.id, Decimal("10"), actor="owner")
    row = db.query(Inventory).filter(Inventory.product_id == p1).first()
    # on_hand 100 -> 90 (sold 10), reserved 30 -> 20
    assert row.on_hand == Decimal("90")
    assert row.reserved == Decimal("20")
    assert row.on_hand - row.reserved == Decimal("70")

