"""Audit logging helpers.

Every mutation records before/after values. Audit rows are append-only: the
API exposes no endpoint to edit or delete them.
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def jsonable(value: Any) -> Any:
    """Convert ORM scalar values to JSON-safe primitives for audit rows."""
    if value is None or isinstance(value, (str, int, bool, float)):
        return value
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (UUID, datetime, date)):
        return str(value)
    if isinstance(value, dict):
        return {str(k): jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return [jsonable(v) for v in value]
    return str(value)


def log_audit(
    db: Session,
    *,
    business_id: UUID,
    action: str,
    entity_type: str,
    entity_id: UUID | None = None,
    before: Any = None,
    after: Any = None,
    actor: str | None = None,
    commit_id: UUID | None = None,
    pending_action_id: UUID | None = None,
    transcript_id: UUID | None = None,
) -> AuditLog:
    """Append one immutable audit record and flush it."""
    row = AuditLog(
        id=uuid4(),
        business_id=business_id,
        commit_id=commit_id,
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before=jsonable(before),
        after=jsonable(after),
        pending_action_id=pending_action_id,
        transcript_id=transcript_id,
    )
    db.add(row)
    db.flush()
    return row
