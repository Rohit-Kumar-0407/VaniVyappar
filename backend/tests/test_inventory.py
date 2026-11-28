"""Unit tests for inventory service (DB-backed, SQLite in-memory)."""

from decimal import Decimal
from uuid import uuid4

from app.models.inventory import Inventory
from app.models.product import Product
from app.services.inventory import (
    InsufficientStock,
    adjust_inventory,
    get_inventory,
    get_low_stock,
)


def _seed(db, business_id):
    p1 = Product(id=uuid4(), business_id=business_id, name="Oil 1L", aliases=[], name_key="oil_1l",
                 variant="1L", brand="F", base_unit="packet", sku="OIL-1L", reorder_level=Decimal("10"))
    p2 = Product(id=uuid4(), business_id=business_id, name="Oil 5L", aliases=[], name_key="oil_5l",
                 variant="5L", brand="F", base_unit="packet", sku="OIL-5L", reorder_level=Decimal("5"))
    db.add_all([p1, p2])
    db.add_all([
        Inventory(id=uuid4(), business_id=business_id, product_id=p1.id, on_hand=Decimal("100"), reserved=Decimal("0")),
        Inventory(id=uuid4(), business_id=business_id, product_id=p2.id, on_hand=Decimal("20"), reserved=Decimal("0")),
    ])
    db.flush()
    return p1.id, p2.id


def test_available_computed(db, business_id):
    p1, p2 = _seed(db, business_id)
    inv = get_inventory(db, business_id)
    by_pid = {i["product_id"]: i for i in inv}
    assert by_pid[str(p1)]["on_hand"] == 100.0
    assert by_pid[str(p1)]["available"] == 100.0
    assert by_pid[str(p1)]["reserved"] == 0.0


def test_low_stock_highlights(db, business_id):
    p1, p2 = _seed(db, business_id)
    low = get_low_stock(db, business_id)
    low_ids = {i["product_id"] for i in low}
    # oil 5L has on_hand 20 > reorder 5 so not low; oil 1L 100 > 10 not low. none low
    assert low_ids == set()


def test_adjust_inventory_reserve(db, business_id):
    p1, p2 = _seed(db, business_id)
    row = (
        db.query(Inventory).filter(Inventory.product_id == p1).first()
    )
    adjust_inventory(db, row, Decimal(0), Decimal(30))
    assert row.on_hand == Decimal("100")
    assert row.reserved == Decimal("30")
    assert row.on_hand - row.reserved == Decimal("70")


def test_adjust_inventory_no_negative(db, business_id):
    p1, p2 = _seed(db, business_id)
    row = db.query(Inventory).filter(Inventory.product_id == p1).first()
    try:
        adjust_inventory(db, row, Decimal(-200), Decimal(0))
        assert False, "should have raised"
    except InsufficientStock:
        pass
    # unchanged
    assert row.on_hand == Decimal("100")


def test_adjust_inventory_reserved_le_on_hand(db, business_id):
    p1, p2 = _seed(db, business_id)
    row = db.query(Inventory).filter(Inventory.product_id == p1).first()
    try:
        adjust_inventory(db, row, Decimal(0), Decimal(150))
        assert False, "should have raised"
    except InsufficientStock:
        pass
    assert row.reserved == Decimal("0")
