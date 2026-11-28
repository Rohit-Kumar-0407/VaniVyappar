"""Atomic commit and undo engine.

A pending draft is turned into domain writes only here. Every write is wrapped
in one DB transaction, recorded in the stock ledger where relevant, described
in a human-readable confirmation summary, and given an undo recipe that is
stored with the commit. Undo never infers state: it refuses when the world has
changed since the commit.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any, TypeVar, cast
from uuid import UUID, uuid4

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.base import Base
from app.models.commit import Commit
from app.models.customer import Customer
from app.models.delivery import Delivery
from app.models.delivery_item import DeliveryItem
from app.models.inventory import Inventory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.pending_action import PendingAction
from app.schemas.action import (
    ActionSpec,
    AddStockAction,
    CancelOrderAction,
    CheckStockAction,
    CreateDeliveryAction,
    CreateOrderAction,
    ListDeliveriesAction,
    ListOrdersAction,
    MarkDeliveryDoneAction,
    MarkDeliveryMissedAction,
    PendingPayload,
)
from app.services.audit import jsonable, log_audit
from app.services.deliveries import (
    create_delivery,
    get_delivery,
    list_deliveries,
    mark_delivery_done,
    mark_delivery_missed,
)
from app.services.errors import (
    DomainError,
    IdempotencyConflictError,
    InvalidStateError,
    NotFoundError,
    UndoNotPossibleError,
)
from app.services.inventory import (
    InsufficientStock,
    adjust_inventory,
    apply_movement,
    get_inventory,
)
from app.services.orders import cancel_order, create_order, list_orders
from app.services.pending import mark_committed

UndoSpec = dict[str, Any]
_T = TypeVar("_T", bound=Base)


@dataclass
class _Audit:
    action: str
    entity_type: str
    entity_id: UUID | None = None
    before: Any = None
    after: Any = None


@dataclass
class _Result:
    text: str
    undo: UndoSpec | None = None
    audits: list[_Audit] = field(default_factory=list)


def _now() -> datetime:
    return datetime.now(UTC)


def _dec(value: Decimal | float | int | str) -> Decimal:
    return Decimal(str(value))


def _inventory_row(db: Session, business_id: UUID, product_id: UUID) -> Inventory | None:
    return db.execute(
        select(Inventory).where(
            Inventory.business_id == business_id,
            Inventory.product_id == product_id,
        ).with_for_update()
    ).scalars().first()


def _scoped(
    db: Session, model: type[_T], business_id: UUID, entity_id: UUID
) -> _T | None:
    return db.execute(
        select(model).where(
            model.business_id == business_id, model.id == entity_id
        )
    ).scalars().first()


def _inventory_snapshot(row: Inventory) -> dict[str, str]:
    return {
        "on_hand": str(_dec(row.on_hand)),
        "reserved": str(_dec(row.reserved)),
    }


def _apply_add_stock(
    db: Session, action: AddStockAction, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    row = _inventory_row(db, business_id, action.product_id)
    if row is None:
        raise NotFoundError("product has no inventory row")
    before = _inventory_snapshot(row)
    qty = _dec(action.quantity_base)
    adjust_inventory(db, row, qty, Decimal(0))
    apply_movement(
        db, business_id, action.product_id, qty, Decimal(0), "receipt",
        actor=actor, commit_id=commit_id,
    )
    return _Result(
        text=f"Added {qty} {action.unit} to product {action.product_id}",
        undo={"type": "add_stock", "product_id": str(action.product_id),
              "quantity_base": str(qty)},
        audits=[_Audit(
            action="add_stock", entity_type="inventory", entity_id=row.id,
            before=before, after=_inventory_snapshot(row),
        )],
    )


def _apply_create_order(
    db: Session, action: CreateOrderAction, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    if _scoped(db, Customer, business_id, action.customer_id) is None:
        raise NotFoundError("customer not found")
    items = [
        {
            "product_id": line.product_id,
            "quantity_base": _dec(line.quantity_base),
            "unit": line.unit,
        }
        for line in action.items
    ]
    order = create_order(db, business_id, action.customer_id, items,
                         actor=actor, commit_id=commit_id)
    text = f"Created order {order.id} for customer {action.customer_id}"
    if action.delivery_date is not None:
        text += f"; delivery date {action.delivery_date.isoformat()}"
    if action.delivery_time:
        text += f" at {action.delivery_time}"
    return _Result(
        text=text,
        undo={"type": "create_order", "order_id": str(order.id)},
        audits=[_Audit(
            action="create_order", entity_type="order", entity_id=order.id,
            before=None, after={"status": order.status, "items": len(items)},
        )],
    )


def _apply_cancel_order(
    db: Session, action: CancelOrderAction, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    order = _scoped(db, Order, business_id, action.order_id)
    if order is None:
        raise NotFoundError("order not found")
    if order.status == "cancelled":
        return _Result(text=f"Order {order.id} was already cancelled")
    previous_status = order.status
    items = [
        {"order_item_id": str(item.id), "reserved_base": str(_dec(item.reserved_base))}
        for item in order.items
    ]
    cancel_order(db, business_id, action.order_id, actor=actor, commit_id=commit_id)
    return _Result(
        text=f"Cancelled order {order.id}",
        undo={
            "type": "cancel_order", "order_id": str(order.id),
            "previous_status": previous_status, "items": items,
        },
        audits=[_Audit(
            action="cancel_order", entity_type="order", entity_id=order.id,
            before={"status": previous_status}, after={"status": "cancelled"},
        )],
    )


def _apply_create_delivery(
    db: Session, action: CreateDeliveryAction, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    if _scoped(db, Order, business_id, action.order_id) is None:
        raise NotFoundError("order not found")
    delivery = create_delivery(
        db, business_id, action.order_id,
        action.scheduled_for.isoformat(),
        action.window_end.isoformat() if action.window_end else None,
        notes=action.notes, actor=actor, commit_id=commit_id,
    )
    return _Result(
        text=f"Scheduled delivery {delivery.id} for {action.scheduled_for.isoformat()}",
        undo={"type": "create_delivery", "delivery_id": str(delivery.id)},
        audits=[_Audit(
            action="create_delivery", entity_type="delivery", entity_id=delivery.id,
            before=None, after={"status": delivery.status},
        )],
    )


def _apply_delivery_done(
    db: Session, action: MarkDeliveryDoneAction, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    delivery = get_delivery(db, business_id, action.delivery_id)
    if delivery is None:
        raise NotFoundError("delivery not found")
    if delivery.status == "done":
        return _Result(text=f"Delivery {delivery.id} was already done")
    previous_delivery_status = delivery.status
    order = _scoped(db, Order, business_id, cast(UUID, delivery.order_id))
    if order is None:
        raise NotFoundError("order not found")
    previous_order_status = order.status
    lines: list[dict[str, str]] = []
    for di in delivery.items:
        oi = _scoped(db, OrderItem, business_id, cast(UUID, di.order_item_id))
        if oi is None:
            raise NotFoundError("order item not found")
        qty = _dec(action.quantities.get(cast(UUID, di.order_item_id), di.quantity_base))
        lines.append({
            "order_item_id": str(oi.id),
            "product_id": str(oi.product_id),
            "quantity": str(qty),
            "previous_reserved_base": str(_dec(oi.reserved_base)),
        })
    mark_delivery_done(
        db, business_id, action.delivery_id,
        {UUID(line["order_item_id"]): _dec(line["quantity"]) for line in lines},
        actor=actor, commit_id=commit_id,
    )
    return _Result(
        text=f"Marked delivery {delivery.id} done ({len(lines)} line(s))",
        undo={
            "type": "mark_delivery_done", "delivery_id": str(delivery.id),
            "previous_delivery_status": previous_delivery_status,
            "previous_order_status": previous_order_status,
            "lines": lines,
        },
        audits=[_Audit(
            action="mark_delivery_done", entity_type="delivery", entity_id=delivery.id,
            before={"status": previous_delivery_status},
            after={"status": delivery.status},
        )],
    )


def _apply_delivery_missed(
    db: Session, action: MarkDeliveryMissedAction, business_id: UUID,
    actor: str | None,
) -> _Result:
    delivery = get_delivery(db, business_id, action.delivery_id)
    if delivery is None:
        raise NotFoundError("delivery not found")
    if delivery.status == "missed":
        return _Result(text=f"Delivery {delivery.id} was already missed")
    previous_status = delivery.status
    mark_delivery_missed(db, business_id, action.delivery_id, actor=actor)
    return _Result(
        text=f"Marked delivery {delivery.id} missed",
        undo={
            "type": "mark_delivery_missed", "delivery_id": str(delivery.id),
            "previous_status": previous_status,
        },
        audits=[_Audit(
            action="mark_delivery_missed", entity_type="delivery",
            entity_id=delivery.id,
            before={"status": previous_status}, after={"status": "missed"},
        )],
    )


def _apply_check_stock(
    db: Session, action: CheckStockAction, business_id: UUID,
) -> _Result:
    rows = get_inventory(db, business_id)
    match = next((r for r in rows if str(r.get("product_id")) == str(action.product_id)), None)
    if match is None:
        return _Result(text=f"No stock row for product {action.product_id}")
    return _Result(
        text=(
            f"Product {action.product_id}: on_hand={match['on_hand']}, "
            f"reserved={match['reserved']}, available={match['available']}"
        )
    )


def _apply_list_orders(
    db: Session, action: ListOrdersAction, business_id: UUID,
) -> _Result:
    orders = list_orders(db, business_id, status=action.status)
    if action.customer_id is not None:
        orders = [o for o in orders if str(o.customer_id) == str(action.customer_id)]
    return _Result(text=f"{len(orders)} order(s) matched")


def _apply_list_deliveries(
    db: Session, action: ListDeliveriesAction, business_id: UUID,
) -> _Result:
    deliveries = list_deliveries(db, business_id, action.date_from, action.date_to)
    return _Result(text=f"{len(deliveries)} delivery/deliveries matched")


def _apply_action(
    db: Session, action: ActionSpec, business_id: UUID,
    actor: str | None, commit_id: UUID,
) -> _Result:
    if action.type == "add_stock":
        return _apply_add_stock(db, action, business_id, actor, commit_id)
    if action.type == "create_order":
        return _apply_create_order(db, action, business_id, actor, commit_id)
    if action.type == "cancel_order":
        return _apply_cancel_order(db, action, business_id, actor, commit_id)
    if action.type == "create_delivery":
        return _apply_create_delivery(db, action, business_id, actor, commit_id)
    if action.type == "mark_delivery_done":
        return _apply_delivery_done(db, action, business_id, actor, commit_id)
    if action.type == "mark_delivery_missed":
        return _apply_delivery_missed(db, action, business_id, actor)
    if action.type == "check_stock":
        return _apply_check_stock(db, action, business_id)
    if action.type == "list_orders":
        return _apply_list_orders(db, action, business_id)
    if action.type == "list_deliveries":
        return _apply_list_deliveries(db, action, business_id)
    raise DomainError(f"unsupported action type: {action.type}")  # pragma: no cover


def commit_pending(
    db: Session,
    pending: PendingAction,
    idempotency_key: str,
    actor: str | None = None,
) -> Commit:
    """Apply a reviewed draft atomically. Replaying the same key is a no-op."""
    existing = db.execute(
        select(Commit).where(
            Commit.business_id == pending.business_id,
            Commit.idempotency_key == idempotency_key,
        )
    ).scalars().first()
    if existing is not None:
        return existing

    other = db.execute(
        select(Commit).where(
            Commit.business_id == pending.business_id,
            Commit.pending_action_id == pending.id,
        )
    ).scalars().first()
    if other is not None:
        raise IdempotencyConflictError(
            "draft was already committed with a different idempotency key"
        )
    if pending.status != "pending":
        raise InvalidStateError(f"draft is {pending.status}, cannot commit")

    spec = PendingPayload.model_validate(pending.payload)
    now = _now()
    commit = Commit(
        id=uuid4(),
        business_id=pending.business_id,
        pending_action_id=pending.id,
        idempotency_key=idempotency_key,
        status="applied",
        applied_at=now,
        summary={},
    )
    db.add(commit)
    db.flush()  # make commit.id available to stock movements and audit rows

    results = [
        _apply_action(db, action, pending.business_id, actor, commit.id)
        for action in spec.actions
    ]
    commit.summary = {
        "text": "; ".join(r.text for r in results) or "No actions applied",
        "results": [{"type": a.type, "text": r.text}
                    for a, r in zip(spec.actions, results, strict=True)],
        # stored in apply order; undo reverses it
        "undo": [jsonable(r.undo) for r in results if r.undo is not None],
        "action_count": len(results),
    }
    db.add(commit)

    for action, result in zip(spec.actions, results, strict=True):
        for audit in result.audits:
            log_audit(
                db, business_id=pending.business_id,
                action=audit.action, entity_type=audit.entity_type,
                entity_id=audit.entity_id, before=audit.before, after=audit.after,
                actor=actor, commit_id=commit.id,
                pending_action_id=pending.id,
                transcript_id=pending.transcript_id,
            )
        _ = action  # type is already captured in the summary

    mark_committed(db, pending)
    db.commit()
    return commit


# ---------------------------------------------------------------------------
# Undo
# ---------------------------------------------------------------------------


def _undo_add_stock(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    product_id = UUID(str(spec["product_id"]))
    qty = _dec(spec["quantity_base"])
    row = _inventory_row(db, business_id, product_id)
    if row is None:
        raise UndoNotPossibleError("inventory row no longer exists")
    before = _inventory_snapshot(row)
    try:
        adjust_inventory(db, row, -qty, Decimal(0))
    except InsufficientStock as exc:
        raise UndoNotPossibleError(f"cannot undo: {exc}") from exc
    apply_movement(
        db, business_id, product_id, -qty, Decimal(0), "undo_receipt",
        actor=actor, commit_id=commit_id,
    )
    log_audit(
        db, business_id=business_id, action="undo_add_stock",
        entity_type="inventory", entity_id=row.id,
        before=before, after=_inventory_snapshot(row),
        actor=actor, commit_id=commit_id,
    )


def _undo_create_order(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    order_id = UUID(str(spec["order_id"]))
    order = _scoped(db, Order, business_id, order_id)
    if order is None:
        raise UndoNotPossibleError("order no longer exists")
    if order.status == "cancelled":
        raise UndoNotPossibleError("order was already cancelled after the commit")
    previous = order.status
    cancel_order(db, business_id, order_id, actor=actor, commit_id=commit_id)
    log_audit(
        db, business_id=business_id, action="undo_create_order",
        entity_type="order", entity_id=order.id,
        before={"status": previous}, after={"status": "cancelled"},
        actor=actor, commit_id=commit_id,
    )


def _undo_cancel_order(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    order_id = UUID(str(spec["order_id"]))
    order = _scoped(db, Order, business_id, order_id)
    if order is None or order.status != "cancelled":
        raise UndoNotPossibleError("order is not in the cancelled state")
    item_specs = {str(i["order_item_id"]): i for i in spec.get("items", [])}
    for item in order.items:
        entry = item_specs.get(str(item.id))
        if entry is None:
            raise UndoNotPossibleError("order item snapshot missing")
        expected = _dec(entry["reserved_base"])
        current = _dec(item.reserved_base)
        if expected <= 0 or current != 0:
            raise UndoNotPossibleError("order item changed since the commit")
        row = _inventory_row(db, business_id, cast(UUID, item.product_id))
        if row is None:
            raise UndoNotPossibleError("inventory row no longer exists")
        before = _inventory_snapshot(row)
        try:
            adjust_inventory(db, row, Decimal(0), expected)
        except InsufficientStock as exc:
            raise UndoNotPossibleError(f"cannot undo: {exc}") from exc
        apply_movement(
            db, business_id, cast(UUID, item.product_id), Decimal(0), expected,
            "undo_cancel", actor=actor, commit_id=commit_id, ref_id=order.id,
        )
        item.reserved_base = cast(float, expected)
        db.add(item)
        log_audit(
            db, business_id=business_id, action="undo_cancel_order",
            entity_type="inventory", entity_id=row.id,
            before=before, after=_inventory_snapshot(row),
            actor=actor, commit_id=commit_id,
        )
    order.status = str(spec["previous_status"])
    db.add(order)
    log_audit(
        db, business_id=business_id, action="undo_cancel_order",
        entity_type="order", entity_id=order.id,
        before={"status": "cancelled"}, after={"status": order.status},
        actor=actor, commit_id=commit_id,
    )


def _undo_create_delivery(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    delivery_id = UUID(str(spec["delivery_id"]))
    delivery = _scoped(db, Delivery, business_id, delivery_id)
    if delivery is None:
        raise UndoNotPossibleError("delivery no longer exists")
    if delivery.status != "scheduled":
        raise UndoNotPossibleError("delivery is no longer scheduled")
    before = {"status": delivery.status, "order_id": str(delivery.order_id)}
    db.execute(delete(DeliveryItem).where(DeliveryItem.delivery_id == delivery_id))
    db.delete(delivery)
    db.flush()
    log_audit(
        db, business_id=business_id, action="undo_create_delivery",
        entity_type="delivery", entity_id=delivery_id,
        before=before, after=None, actor=actor, commit_id=commit_id,
    )


def _undo_delivery_done(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    delivery_id = UUID(str(spec["delivery_id"]))
    delivery = _scoped(db, Delivery, business_id, delivery_id)
    if delivery is None or delivery.status != "done":
        raise UndoNotPossibleError("delivery is not in the done state")
    for line in spec.get("lines", []):
        item_id = UUID(str(line["order_item_id"]))
        item = _scoped(db, OrderItem, business_id, item_id)
        if item is None:
            raise UndoNotPossibleError("order item no longer exists")
        qty = _dec(line["quantity"])
        previous = _dec(line["previous_reserved_base"])
        if _dec(item.reserved_base) != previous - qty:
            raise UndoNotPossibleError("order item changed since the commit")
        product_id = cast(UUID, item.product_id)
        row = _inventory_row(db, business_id, product_id)
        if row is None:
            raise UndoNotPossibleError("inventory row no longer exists")
        before = _inventory_snapshot(row)
        try:
            adjust_inventory(db, row, qty, qty)
        except InsufficientStock as exc:
            raise UndoNotPossibleError(f"cannot undo: {exc}") from exc
        apply_movement(
            db, business_id, product_id, qty, qty, "undo_sale",
            actor=actor, commit_id=commit_id, ref_id=item_id,
        )
        item.reserved_base = cast(float, previous)
        db.add(item)
        log_audit(
            db, business_id=business_id, action="undo_delivery_done",
            entity_type="inventory", entity_id=row.id,
            before=before, after=_inventory_snapshot(row),
            actor=actor, commit_id=commit_id,
        )
    order = _scoped(db, Order, business_id, cast(UUID, delivery.order_id))
    if order is not None:
        order.status = str(spec["previous_order_status"])
        db.add(order)
    delivery.status = str(spec["previous_delivery_status"])
    db.add(delivery)
    log_audit(
        db, business_id=business_id, action="undo_delivery_done",
        entity_type="delivery", entity_id=delivery.id,
        before={"status": "done"}, after={"status": delivery.status},
        actor=actor, commit_id=commit_id,
    )


def _undo_delivery_missed(
    db: Session, business_id: UUID, spec: UndoSpec, actor: str | None,
    commit_id: UUID,
) -> None:
    delivery_id = UUID(str(spec["delivery_id"]))
    delivery = _scoped(db, Delivery, business_id, delivery_id)
    if delivery is None or delivery.status != "missed":
        raise UndoNotPossibleError("delivery is not in the missed state")
    previous = delivery.status
    delivery.status = str(spec["previous_status"])
    db.add(delivery)
    log_audit(
        db, business_id=business_id, action="undo_delivery_missed",
        entity_type="delivery", entity_id=delivery.id,
        before={"status": previous}, after={"status": delivery.status},
        actor=actor, commit_id=commit_id,
    )


_UNDO_HANDLERS: dict[str, Any] = {
    "add_stock": _undo_add_stock,
    "create_order": _undo_create_order,
    "cancel_order": _undo_cancel_order,
    "create_delivery": _undo_create_delivery,
    "mark_delivery_done": _undo_delivery_done,
    "mark_delivery_missed": _undo_delivery_missed,
}


def undo_commit(
    db: Session,
    business_id: UUID,
    commit_id: UUID,
    actor: str | None = None,
    idempotency_key: str | None = None,
) -> Commit:
    """Reverse a commit using its stored recipe. Refuses if state has moved."""
    commit = _scoped(db, Commit, business_id, commit_id)
    if commit is None:
        raise NotFoundError("commit not found")
    if commit.status == "undone":
        if idempotency_key and commit.summary.get("undo_key") == idempotency_key:
            return commit
        raise IdempotencyConflictError("commit was already undone")
    if commit.status != "applied":
        raise InvalidStateError(f"commit is {commit.status}, cannot undo")

    stored_undo_key = commit.summary.get("undo_key")
    if idempotency_key and stored_undo_key and stored_undo_key != idempotency_key:
        raise IdempotencyConflictError("undo idempotency key mismatch")
    for spec in reversed(commit.summary.get("undo", [])):
        handler = _UNDO_HANDLERS.get(str(spec.get("type")))
        if handler is None:
            raise UndoNotPossibleError(f"no undo recipe for {spec.get('type')}")
        handler(db, business_id, spec, actor, commit.id)

    commit.status = "undone"
    commit.undone_at = _now()
    if idempotency_key and not stored_undo_key:
        # Assign a new dict so SQLAlchemy tracks the JSON column mutation.
        commit.summary = {**commit.summary, "undo_key": idempotency_key}
    db.add(commit)
    log_audit(
        db, business_id=business_id, action="undo_commit",
        entity_type="commit", entity_id=commit.id,
        before={"status": "applied"}, after={"status": "undone"},
        actor=actor, commit_id=commit.id,
    )
    db.commit()
    return commit


def get_commit(db: Session, business_id: UUID, commit_id: UUID) -> Commit | None:
    return _scoped(db, Commit, business_id, commit_id)


def list_commits(db: Session, business_id: UUID) -> list[Commit]:
    return list(
        db.execute(
            select(Commit)
            .where(Commit.business_id == business_id)
            .order_by(Commit.created_at.desc())
        ).scalars().all()
    )
