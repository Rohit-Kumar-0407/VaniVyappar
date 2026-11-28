"""Delivery service: scheduling, mark done/missed, partial delivery."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.delivery import Delivery
from app.models.delivery_item import DeliveryItem
from app.models.order import Order
from app.services.orders import fulfill_line


def list_deliveries(
    db: Session,
    business_id: UUID,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> Sequence[Delivery]:
    q = select(Delivery).where(Delivery.business_id == business_id)
    if date_from:
        q = q.where(Delivery.scheduled_for >= date_from)
    if date_to:
        q = q.where(Delivery.scheduled_for <= date_to)
    q = q.order_by(Delivery.scheduled_for.asc())
    return db.execute(q).scalars().all()


def get_delivery(db: Session, business_id: UUID, delivery_id: UUID) -> Delivery | None:
    return (
        db.execute(
            select(Delivery)
            .options(
                joinedload(Delivery.order).joinedload(Order.customer),
                selectinload(Delivery.items).joinedload(DeliveryItem.order_item),
            )
            .where(Delivery.business_id == business_id, Delivery.id == delivery_id)
        )
        .scalars()
        .first()
    )


def create_delivery(
    db: Session,
    business_id: UUID,
    order_id: UUID,
    scheduled_for: str,
    window_end: str | None = None,
    notes: str | None = None,
    actor: str | None = None,
    commit_id: UUID | None = None,
) -> Delivery:
    delivery = Delivery(
        id=uuid4(),
        business_id=business_id,
        order_id=order_id,
        scheduled_for=scheduled_for,
        window_end=window_end,
        status="scheduled",
        notes=notes,
    )
    db.add(delivery)
    db.flush()
    return delivery


def mark_delivery_done(
    db: Session,
    business_id: UUID,
    delivery_id: UUID,
    line_quantities: dict[UUID, Decimal],
    actor: str | None = None,
    commit_id: UUID | None = None,
) -> Delivery:
    """Mark delivery done with per-line quantities.

    For each delivered line: on_hand -= q, reserved -= q (fulfilment).
    Partial delivery -> order partially_fulfilled, remainder stays reserved.
    """
    delivery = get_delivery(db, business_id, delivery_id)
    if delivery is None:
        raise ValueError("delivery not found")
    if delivery.status == "done":
        return delivery

    any_partial = False
    for di in delivery.items:
        oi_id = di.order_item_id
        qty = line_quantities.get(oi_id, di.quantity_base)
        # fulfil from the order item's reservation
        fulfill_line(db, business_id, oi_id, qty, actor=actor, commit_id=commit_id)
        if qty < di.quantity_base:
            any_partial = True

    delivery.status = "done"
    db.add(delivery)
    # update order status
    order = delivery.order
    if any_partial:
        order.status = "partially_fulfilled"
    else:
        order.status = "fulfilled"
    db.add(order)
    db.flush()
    return delivery


def mark_delivery_missed(
    db: Session,
    business_id: UUID,
    delivery_id: UUID,
    actor: str | None = None,
    commit_id: UUID | None = None,
) -> Delivery:
    delivery = get_delivery(db, business_id, delivery_id)
    if delivery is None:
        raise ValueError("delivery not found")
    delivery.status = "missed"
    db.add(delivery)
    db.flush()
    return delivery
