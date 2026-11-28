"""Inventory service: deterministic stock math with invariants.

available = on_hand - reserved (computed, never stored).
CHECK: on_hand >= 0, reserved >= 0, reserved <= on_hand.
"""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, cast
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.inventory import Inventory
from app.models.stock_movement import StockMovement


class InsufficientStock(Exception):
    """Raised when a reservation/sale would exceed available stock."""


def get_inventory(db: Session, business_id: UUID) -> list[dict[str, Any]]:
    """List inventory with computed available stock, joined to product."""
    rows = (
        db.execute(
            select(Inventory)
            .options(joinedload(Inventory.product))
            .where(Inventory.business_id == business_id)
            .order_by(Inventory.product_id)
        )
        .scalars()
        .all()
    )
    out = []
    for inv in rows:
        p = inv.product
        available = inv.on_hand - inv.reserved
        out.append(
            {
                "id": str(inv.id),
                "product_id": str(p.id),
                "name": p.name,
                "variant": p.variant,
                "brand": p.brand,
                "sku": p.sku,
                "base_unit": p.base_unit,
                "on_hand": float(inv.on_hand),
                "reserved": float(inv.reserved),
                "available": float(available),
                "reorder_level": float(p.reorder_level),
                "low_stock": available <= p.reorder_level,
            }
        )
    return out


def get_low_stock(db: Session, business_id: UUID) -> list[dict[str, Any]]:
    return [i for i in get_inventory(db, business_id) if i["low_stock"]]


def get_product_for_update(db: Session, business_id: UUID, product_id: UUID) -> Inventory | None:
    """Lock the inventory row for a product (row lock)."""
    return (
        db.execute(
            select(Inventory)
            .where(Inventory.business_id == business_id, Inventory.product_id == product_id)
            .with_for_update()
        )
        .scalars()
        .first()
    )


def lock_products_in_id_order(
    db: Session, business_id: UUID, product_ids: list[UUID]
) -> list[Inventory]:
    """Lock multiple inventory rows in ascending id order to avoid deadlocks."""
    product_ids = sorted(set(product_ids))
    locked = []
    for pid in product_ids:
        row = get_product_for_update(db, business_id, pid)
        if row is None:
            row = Inventory(
                id=uuid4(),
                business_id=business_id,
                product_id=pid,
                on_hand=Decimal(0),
                reserved=Decimal(0),
            )
            db.add(row)
            db.flush()
        locked.append(row)
    return locked


def apply_movement(
    db: Session,
    business_id: UUID,
    product_id: UUID,
    on_hand_delta: Decimal,
    reserved_delta: Decimal,
    reason: str,
    actor: str | None = None,
    commit_id: UUID | None = None,
    ref_id: UUID | None = None,
    occurred_at: str | None = None,
) -> StockMovement:
    """Append a stock movement row (append-only ledger)."""
    movement = StockMovement(
        id=uuid4(),
        business_id=business_id,
        product_id=product_id,
        on_hand_delta=on_hand_delta,
        reserved_delta=reserved_delta,
        reason=reason,
        commit_id=commit_id,
        ref_id=ref_id,
        actor=actor,
        occurred_at=occurred_at or datetime.now(UTC).isoformat(),
    )
    db.add(movement)
    db.flush()
    return movement


def adjust_inventory(
    db: Session,
    inventory_row: Inventory,
    on_hand_delta: Decimal,
    reserved_delta: Decimal,
) -> None:
    """Apply deltas to an inventory row, enforcing invariants.

    Raises InsufficientStock if reserved > on_hand after adjustment or
    on_hand < 0.
    """
    current_on_hand = Decimal(str(inventory_row.on_hand))
    current_reserved = Decimal(str(inventory_row.reserved))
    new_on_hand = current_on_hand + on_hand_delta
    new_reserved = current_reserved + reserved_delta

    if new_on_hand < 0:
        raise InsufficientStock("on_hand would go negative")
    if new_reserved < 0:
        raise InsufficientStock("reserved would go negative")
    if new_reserved > new_on_hand:
        raise InsufficientStock("reserved would exceed on_hand")

    inventory_row.on_hand = cast(float, new_on_hand)
    inventory_row.reserved = cast(float, new_reserved)
    db.add(inventory_row)
    db.flush()
