"""Commit/undo engine tests with audit verification."""

from decimal import Decimal
from uuid import UUID, uuid4

from app.models.audit_log import AuditLog
from app.models.customer import Customer
from app.models.inventory import Inventory
from app.models.order import Order
from app.models.product import Product
from app.models.stock_movement import StockMovement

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
            id=uuid4(), business_id=BID, product_id=PRODUCT_ID,
            on_hand=Decimal("100"), reserved=Decimal("0"),
        ),
    ])
    session.commit()


def _create_pending(client, headers, payload):
    res = client.post("/v1/pending", json={"payload": payload}, headers=headers)
    assert res.status_code == 201, res.text
    return res.json()


def _confirm(client, headers, pending_id, key):
    return client.post(
        f"/v1/pending/{pending_id}/confirm",
        headers={**headers, "Idempotency-Key": key},
    )


def test_add_stock_commit_undo_and_audit(api):
    client, session, headers = api
    _seed(session)
    pending = _create_pending(client, headers, {
        "actions": [{
            "type": "add_stock", "product_id": str(PRODUCT_ID),
            "quantity_base": "25", "unit": "packet",
        }]
    })
    commit = _confirm(client, headers, pending["id"], "key-add-001")
    assert commit.status_code == 200, commit.text
    body = commit.json()
    assert body["status"] == "applied"
    assert "Added 25" in body["summary"]["text"]
    assert body["summary"]["undo"][0]["type"] == "add_stock"

    session.expire_all()
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    assert float(inv.on_hand) == 125.0
    movement = session.query(StockMovement).filter(
        StockMovement.reason == "receipt"
    ).first()
    assert movement is not None
    assert float(movement.on_hand_delta) == 25.0
    audits = session.query(AuditLog).filter(
        AuditLog.action == "add_stock"
    ).all()
    assert len(audits) == 1
    assert audits[0].commit_id == UUID(body["id"])

    undone = client.post(
        f"/v1/commits/{body['id']}/undo",
        headers={**headers, "Idempotency-Key": "undo-add-001"},
    )
    assert undone.status_code == 200, undone.text
    assert undone.json()["status"] == "undone"
    session.expire_all()
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    assert float(inv.on_hand) == 100.0
    assert session.query(AuditLog).filter(
        AuditLog.action == "undo_commit"
    ).count() == 1


def test_create_order_commit_and_undo_releases_stock(api):
    client, session, headers = api
    _seed(session)
    pending = _create_pending(client, headers, {
        "actions": [{
            "type": "create_order", "customer_id": str(CUSTOMER_ID),
            "items": [{
                "product_id": str(PRODUCT_ID),
                "quantity_base": "30", "unit": "packet",
            }],
        }]
    })
    commit = _confirm(client, headers, pending["id"], "key-order-001")
    assert commit.status_code == 200, commit.text
    session.expire_all()
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    assert float(inv.reserved) == 30.0
    assert session.query(Order).count() == 1

    undo = client.post(
        f"/v1/commits/{commit.json()['id']}/undo", headers=headers
    )
    assert undo.status_code == 200, undo.text
    session.expire_all()
    order = session.query(Order).first()
    assert order.status == "cancelled"
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    assert float(inv.reserved) == 0.0


def test_undo_refuses_when_state_changed(api):
    client, session, headers = api
    _seed(session)
    pending = _create_pending(client, headers, {
        "actions": [{
            "type": "add_stock", "product_id": str(PRODUCT_ID),
            "quantity_base": "50", "unit": "packet",
        }]
    })
    commit = _confirm(client, headers, pending["id"], "key-add-002")
    assert commit.status_code == 200

    # Consume the received stock so reversing the receipt would go negative.
    inv = session.query(Inventory).filter(Inventory.product_id == PRODUCT_ID).first()
    inv.on_hand = Decimal("20")
    session.commit()

    undo = client.post(
        f"/v1/commits/{commit.json()['id']}/undo", headers=headers
    )
    assert undo.status_code == 409
    assert "undo" in undo.json()["detail"].lower()


def test_undo_is_idempotent_with_same_key(api):
    client, session, headers = api
    _seed(session)
    pending = _create_pending(client, headers, {
        "actions": [{
            "type": "add_stock", "product_id": str(PRODUCT_ID),
            "quantity_base": "10", "unit": "packet",
        }]
    })
    commit = _confirm(client, headers, pending["id"], "key-add-003").json()
    url = f"/v1/commits/{commit['id']}/undo"
    first = client.post(url, headers={**headers, "Idempotency-Key": "undo-key-03"})
    second = client.post(url, headers={**headers, "Idempotency-Key": "undo-key-03"})
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["status"] == "undone"
