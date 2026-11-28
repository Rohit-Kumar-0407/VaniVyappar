"""Unit tests for deterministic normalizers (no DB needed)."""

from datetime import time
from decimal import Decimal

from app.models.product_unit import ProductUnit
from app.services.normalizers import (
    normalize_quantity,
    normalize_text,
    parse_datetime_expr,
    parse_number,
)


class FakeProduct:
    def __init__(self, pid, units=None):
        self.id = pid
        self.product_units = units or []


def test_parse_number_arabic():
    assert parse_number("100").value == Decimal("100")
    assert parse_number("1.5").value == Decimal("1.5")


def test_parse_number_devanagari_digits():
    assert parse_number("१००").value == Decimal("100")


def test_parse_number_hindi_words():
    assert parse_number("paanch").value == Decimal("5")
    assert parse_number("do").value == Decimal("2")


def test_parse_number_composite():
    assert parse_number("do sau").value == Decimal("200")
    assert parse_number("dedh sau").value == Decimal("150")
    assert parse_number("dhai sau").value == Decimal("250")
    assert parse_number("paanch hazaar").value == Decimal("5000")


def test_parse_number_special():
    assert parse_number("dedh").value == Decimal("1.5")
    assert parse_number("dhai").value == Decimal("2.5")
    assert parse_number("adha").value == Decimal("0.5")


def test_parse_number_blank():
    assert parse_number("abc").value is None


def test_normalize_quantity_base_conversion():
    product = FakeProduct(
        "p1",
        [
            ProductUnit(unit="carton", factor_to_base=Decimal("10")),
            ProductUnit(unit="packet", factor_to_base=Decimal("1")),
        ],
    )
    r = normalize_quantity("10", "carton", product)
    assert r.state == "filled"
    assert r.quantity == Decimal("10")
    assert r.quantity_base == Decimal("100")


def test_normalize_quantity_unknown_unit_blank():
    product = FakeProduct("p1", [ProductUnit(unit="packet", factor_to_base=Decimal("1"))])
    r = normalize_quantity("5", "dozen", product)
    assert r.state == "blank"
    assert r.quantity_base is None


def test_normalize_quantity_missing():
    product = FakeProduct("p1", [])
    r = normalize_quantity(None, None, product)
    assert r.state == "blank"


def test_parse_datetime_before_am():
    res = parse_datetime_expr("before 11 AM")
    assert res["state"] == "filled"
    assert res["value"].hour == 11


def test_parse_datetime_bare_baje_business_hours():
    # 11 baje: only 11 AM within business hours (9-21) uniquely
    res = parse_datetime_expr("11 baje")
    assert res["state"] == "filled"
    assert res["value"].hour == 11


def test_parse_datetime_bare_baje_ambiguous():
    # with wide business hours, 5 AM and 5 PM both valid -> blank with both candidates
    res = parse_datetime_expr("5 baje", business_start=time(0, 0), business_end=time(23, 59))
    assert res["state"] == "blank"
    assert len(res["candidates"]) == 2


def test_normalize_text_strips_honorifics():
    assert "rahul" in normalize_text("Rahul bhai").lower()
