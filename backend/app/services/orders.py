"""Order service: reservation, backorder, edits, cancellation.

Stock math is deterministic. Confirming an order reserves stock up to available;
shortfall is backordered per the user's section-6 choice (never pre-selected).
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any, cast
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.delivery import Delivery
from app.models.inventory import Inventory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.services.inventory import (
    adjust_inventory,
    apply_movement,
    lock_products_in_id_order,
)


def get_order(db: Session, business_id: UUID, order_id: UUID) -> Order | None:
    return (
        db.execute(
            select(Order)
            .options(
                joinedload(Order.items).joinedload(OrderItem.product),
                joinedload(Order.deliveries).joinedload(Delivery.items),
            )
            .where(Order.business_id == business_id, Order.id == order_id)
        )
        .scalars()
        .first()
    )


def list_orders(db: Session, business_id: UUID, status: str | None = None) -> list[Order]:
    q = select(Order).where(Order.business_id == business_id)
    if status:
        q = q.where(Order.status == status)
    q = q.order_by(Order.created_at.desc())
    return list(db.execute(q).scalars().all())


def _open_orders_for_customer(db: Session, business_id: UUID, customer_id: UUID) -> list[Order]:
    return list_orders(
        db, business_id
    )  # filtered in caller for open statuses + customer


def create_order(
    db: Session,
    business_id: UUID,
    customer_id: UUID,
    items: list[dict[str, Any]],
    actor: str | None = None,
    commit_id: UUID | None = None,
) -> Order:
    """Create a confirmed order and reserve stock.

    items: [{product_id, quantity_base, unit}]
    Reserves up to available; remainder backordered.
    All stock mutations use row locks in id order.
    """
    order = Order(
        id=uuid4(),
        business_id=business_id,
        customer_id=customer_id,
        status="confirmed",
        created_via="voice",
    )
    db.add(order)
    db.flush()

    product_ids = [it["product_id"] for it in items]
    locked = {str(r.product_id): r for r in lock_products_in_id_order(db, business_id, product_ids)}

    for it in items:
        pid = cast(UUID, it["product_id"])
        qty_base = Decimal(str(it["quantity_base"]))
        row = locked.get(str(pid))
        if row is None:
            # no inventory row: everything backordered
            reserved = Decimal(0)
            backordered = qty_base
        else:
            available = Decimal(str(row.on_hand)) - Decimal(str(row.reserved))
            reserved = cast(Decimal, min(qty_base, available))
            backordered = qty_base - reserved
            adjust_inventory(db, row, Decimal(0), reserved)
            apply_movement(
                db, business_id, pid, Decimal(0), reserved, "reservation",
                actor=actor, commit_id=commit_id, ref_id=order.id,
            )

        db.add(
            OrderItem(
                id=uuid4(),
                business_id=business_id,
                order_id=order.id,
                product_id=pid,
                quantity=qty_base,
                unit=it.get("unit", ""),
                quantity_base=qty_base,
                reserved_base=reserved,
                backordered_base=backordered,
            )
        )
    db.flush()
    return order


def cancel_order(
    db: Session, business_id: UUID, order_id: UUID, actor: str | None = None,
    commit_id: UUID | None = None,
) -> Order:
    """Cancel an order: release all its reservations."""
    order = get_order(db, business_id, order_id)
    if order is None:
        raise ValueError("order not found")
    if order.status == "cancelled":
        return order

    for item in order.items:
        reserved = Decimal(str(item.reserved_base))
        if reserved > 0:
            row = (
                db.execute(
                    select(Inventory).where(
                        Inventory.business_id == business_id,
                        Inventory.product_id == item.product_id,
                    ).with_for_update()
                )
                .scalars()
                .first()
            )
            if row:
                adjust_inventory(db, row, Decimal(0), -reserved)
                apply_movement(
                    db, business_id, cast(UUID, item.product_id), Decimal(0), -reserved,
                    "release", actor=actor, commit_id=commit_id, ref_id=order.id,
                )
        item.reserved_base = Decimal(0)
        db.add(item)

    order.status = "cancelled"
    db.add(order)
    db.flush()
    return order


def fulfill_line(
    db: Session,
    business_id: UUID,
    order_item_id: UUID,
    delivered_qty_base: Decimal,
    actor: str | None = None,
    commit_id: UUID | None = None,
) -> OrderItem:
    """Convert reservation to sale for a delivered quantity.

    on_hand -= q, reserved -= q. Remaining reserved stays as backorder.
    """
    item = (
        db.execute(
            select(OrderItem)
            .options(joinedload(OrderItem.product))
            .where(OrderItem.business_id == business_id, OrderItem.id == order_item_id)
        )
        .scalars()
        .first()
    )
    if item is None:
        raise ValueError("order item not found")
    q = cast(Decimal, min(delivered_qty_base, Decimal(str(item.reserved_base))))
    if q > 0:
        row = (
            db.execute(
                select(Inventory).where(
                    Inventory.business_id == business_id,
                    Inventory.product_id == item.product_id,
                ).with_for_update()
            )
            .scalars()
            .first()
        )
        if row:
            adjust_inventory(db, row, -q, -q)
            apply_movement(
                db, business_id, cast(UUID, item.product_id), -q, -q, "sale",
                actor=actor, commit_id=commit_id, ref_id=cast(UUID, item.order_id),
            )
        item.reserved_base = cast(float, Decimal(str(item.reserved_base)) - q)
        db.add(item)
    db.flush()
    return item
