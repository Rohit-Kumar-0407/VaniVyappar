"""Pending draft lifecycle and confirmation API tests."""

from decimal import Decimal
from uuid import UUID, uuid4

from app.models.customer import Customer
from app.models.inventory import Inventory
from app.models.product import Product

BID = UUID("11111111-1111-1111-1111-111111111111")
PRODUCT_ID = uuid4()
CUSTOMER_ID = uuid4()


def _seed(session):
    session.add_all([
        Customer(
            id=CUSTOMER_ID, business_id=BID,
            name="Rahul Traders", aliases=[], name_key="rahul_traders",
        ),
        Product(
            id=PRODUCT_ID, business_id=BID,
            name="Oil 1L", aliases=[], name_key="oil_1l", variant="1L",
            brand="Test", base_unit="packet", sku="OIL1",
            reorder_level=Decimal("5"),
        ),
        Inventory(
            id=uuid4(), business_id=BID,
            product_id=PRODUCT_ID, on_hand=Decimal("100"), reserved=Decimal("0"),
        ),
    ])
    session.commit()


def _add_stock_payload(qty="10"):
    return {
        "actions": [{
            "type": "add_stock",
            "product_id": str(PRODUCT_ID),
            "quantity_base": qty,
            "unit": "packet",
        }]
    }


def test_create_get_patch_and_version_conflict(api):
    client, session, headers = api
    _seed(session)
    created = client.post(
        "/v1/pending",
        json={"payload": _add_stock_payload(), "mode": "large"},
        headers=headers,
    )
    assert created.status_code == 201, created.text
    data = created.json()
    assert data["status"] == "pending"
    assert data["version"] == 1
    assert "Add 10" in data["summary"]

    got = client.get(f"/v1/pending/{data['id']}", headers=headers)
    assert got.status_code == 200

    patched = client.patch(
        f"/v1/pending/{data['id']}",
        json={"expected_version": 1, "payload": _add_stock_payload("20")},
        headers=headers,
    )
    assert patched.status_code == 200
    assert patched.json()["version"] == 2

    conflict = client.patch(
        f"/v1/pending/{data['id']}",
        json={"expected_version": 1, "payload": _add_stock_payload("30")},
        headers=headers,
    )
    assert conflict.status_code == 409


def test_reject_and_confirm_requires_idempotency_key(api):
    client, session, headers = api
    _seed(session)
    pending = client.post(
        "/v1/pending", json={"payload": _add_stock_payload()}, headers=headers
    ).json()

    no_key = client.post(f"/v1/pending/{pending['id']}/confirm", headers=headers)
    assert no_key.status_code == 422

    rejected = client.post(
        f"/v1/pending/{pending['id']}/reject", headers=headers
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"

    confirm = client.post(
        f"/v1/pending/{pending['id']}/confirm",
        headers={**headers, "Idempotency-Key": "key-rejected-001"},
    )
    assert confirm.status_code == 409


def test_confirm_is_idempotent(api):
    client, session, headers = api
    _seed(session)
    pending = client.post(
        "/v1/pending", json={"payload": _add_stock_payload()}, headers=headers
    ).json()
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    before = float(inv.on_hand)

    first = client.post(
        f"/v1/pending/{pending['id']}/confirm",
        headers={**headers, "Idempotency-Key": "key-confirm-001"},
    )
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "applied"
    assert "undo" in first.json()["summary"]

    second = client.post(
        f"/v1/pending/{pending['id']}/confirm",
        headers={**headers, "Idempotency-Key": "key-confirm-001"},
    )
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]
    session.expire_all()
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    assert float(inv.on_hand) == before + 10  # applied exactly once

    different = client.post(
        f"/v1/pending/{pending['id']}/confirm",
        headers={**headers, "Idempotency-Key": "key-confirm-002"},
    )
    assert different.status_code == 409
