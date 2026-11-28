"""Pending action (draft) lifecycle.

A draft is never written to domain tables. Users may edit it (with optimistic
concurrency), reject it, or confirm it. Only confirm reaches the commit engine.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.pending_action import PendingAction
from app.schemas.action import PendingPayload
from app.services.errors import InvalidStateError, NotFoundError, VersionConflictError


def _expires_at(mode: str, now: datetime) -> datetime:
    settings = get_settings()
    minutes = (
        settings.short_draft_expire_minutes
        if mode == "short"
        else settings.large_draft_expire_hours * 60
    )
    return now + timedelta(minutes=minutes)


def build_summary(payload: dict[str, Any]) -> str:
    """Human-readable review text derived deterministically from the payload."""
    try:
        spec = PendingPayload.model_validate(payload)
    except Exception:
        return "Unreadable draft — review required"
    lines: list[str] = []
    for action in spec.actions:
        if action.type == "add_stock":
            lines.append(
                f"Add {action.quantity_base} {action.unit} to product {action.product_id}"
            )
        elif action.type == "create_order":
            lines.append(
                f"Create order for customer {action.customer_id} "
                f"with {len(action.items)} line(s)"
            )
        elif action.type == "cancel_order":
            lines.append(f"Cancel order {action.order_id}")
        elif action.type == "create_delivery":
            lines.append(f"Schedule delivery {action.scheduled_for.isoformat()}")
        elif action.type == "mark_delivery_done":
            lines.append(f"Mark delivery {action.delivery_id} done")
        elif action.type == "mark_delivery_missed":
            lines.append(f"Mark delivery {action.delivery_id} missed")
        elif action.type == "check_stock":
            lines.append(f"Check stock of product {action.product_id}")
        elif action.type == "list_orders":
            lines.append("List orders")
        elif action.type == "list_deliveries":
            lines.append("List deliveries")
    return "; ".join(lines) if lines else "No actions"


def create_pending(
    db: Session,
    business_id: UUID,
    payload: dict[str, Any],
    mode: str = "large",
    transcript_id: UUID | None = None,
    auto_confirm_eligible: bool = False,
) -> PendingAction:
    """Create a new draft in 'pending' status."""
    if mode not in {"short", "large"}:
        raise InvalidStateError("mode must be short or large")
    # Validate before storing; the commit engine also re-validates.
    PendingPayload.model_validate(payload)
    now = datetime.now(UTC)
    row = PendingAction(
        id=uuid4(),
        business_id=business_id,
        payload=payload,
        summary=build_summary(payload),
        mode=mode,
        status="pending",
        auto_confirm_eligible=auto_confirm_eligible,
        transcript_id=transcript_id,
        version=1,
        expires_at=_expires_at(mode, now),
    )
    db.add(row)
    db.flush()
    return row


def get_pending(
    db: Session, business_id: UUID, pending_id: UUID
) -> PendingAction | None:
    return db.execute(
        select(PendingAction).where(
            PendingAction.business_id == business_id,
            PendingAction.id == pending_id,
        )
    ).scalars().first()


def require_pending(db: Session, business_id: UUID, pending_id: UUID) -> PendingAction:
    row = get_pending(db, business_id, pending_id)
    if row is None:
        raise NotFoundError("pending action not found")
    return row


def list_pending(
    db: Session, business_id: UUID, status: str | None = None
) -> Sequence[PendingAction]:
    q = select(PendingAction).where(PendingAction.business_id == business_id)
    if status:
        q = q.where(PendingAction.status == status)
    q = q.order_by(PendingAction.created_at.desc())
    return db.execute(q).scalars().all()


def patch_pending(
    db: Session,
    business_id: UUID,
    pending_id: UUID,
    expected_version: int,
    payload: dict[str, Any],
    summary: str | None = None,
) -> PendingAction:
    """Edit a pending draft only if its version still matches."""
    row = require_pending(db, business_id, pending_id)
    if row.status != "pending":
        raise InvalidStateError(f"draft is {row.status}, not editable")
    if row.version != expected_version:
        raise VersionConflictError(
            f"draft version is {row.version}, expected {expected_version}"
        )
    PendingPayload.model_validate(payload)
    row.payload = payload
    row.summary = summary or build_summary(payload)
    row.version += 1
    db.add(row)
    db.flush()
    return row


def reject_pending(db: Session, business_id: UUID, pending_id: UUID) -> PendingAction:
    row = require_pending(db, business_id, pending_id)
    if row.status != "pending":
        raise InvalidStateError(f"draft is {row.status}, cannot reject")
    row.status = "rejected"
    db.add(row)
    db.flush()
    return row


def mark_committed(db: Session, row: PendingAction) -> None:
    """Called by the commit engine after domain writes succeed."""
    row.status = "committed"
    db.add(row)
    db.flush()
