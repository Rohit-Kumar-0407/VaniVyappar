"""Pending action endpoints: review, edit, reject, and confirm."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header, status
from sqlalchemy.orm import Session

from app.core.auth import AuthContext, get_current_user
from app.db.session import get_db
from app.schemas.commit import CommitOut
from app.schemas.pending import (
    PendingCreateRequest,
    PendingOut,
    PendingPatchRequest,
)
from app.services.commit import commit_pending
from app.services.pending import (
    create_pending,
    list_pending,
    patch_pending,
    reject_pending,
    require_pending,
)

router = APIRouter()


@router.get("", response_model=list[PendingOut])
def list_pending_endpoint(
    status_filter: str | None = None,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PendingOut]:
    rows = list_pending(db, auth.business_id, status_filter)
    return [PendingOut.model_validate(r) for r in rows]


@router.post("", response_model=PendingOut, status_code=status.HTTP_201_CREATED)
def create_pending_endpoint(
    body: PendingCreateRequest,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingOut:
    row = create_pending(
        db,
        auth.business_id,
        body.payload.model_dump(mode="json"),
        mode=body.mode,
        transcript_id=body.transcript_id,
        auto_confirm_eligible=body.auto_confirm_eligible,
    )
    db.commit()
    return PendingOut.model_validate(row)


@router.get("/{pending_id}", response_model=PendingOut)
def get_pending_endpoint(
    pending_id: UUID,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingOut:
    row = require_pending(db, auth.business_id, pending_id)
    return PendingOut.model_validate(row)


@router.patch("/{pending_id}", response_model=PendingOut)
def patch_pending_endpoint(
    pending_id: UUID,
    body: PendingPatchRequest,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingOut:
    row = patch_pending(
        db,
        auth.business_id,
        pending_id,
        body.expected_version,
        body.payload.model_dump(mode="json"),
        body.summary,
    )
    db.commit()
    return PendingOut.model_validate(row)


@router.post("/{pending_id}/reparse")
def reparse(
    pending_id: UUID,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    """Reparse stored transcript (wired in Phase 5 with the ONNX parser)."""
    _ = (pending_id, auth)
    return {"status": "stub", "note": "implemented in Phase 5"}


@router.post("/{pending_id}/append")
def append(
    pending_id: UUID,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    """Append another utterance to a draft (wired in Phase 5)."""
    _ = (pending_id, auth)
    return {"status": "stub", "note": "implemented in Phase 5"}


@router.post("/{pending_id}/confirm", response_model=CommitOut)
def confirm(
    pending_id: UUID,
    idempotency_key: str = Header(..., min_length=8, alias="Idempotency-Key"),
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitOut:
    """Tap-only confirmation: apply all reviewed actions in one transaction."""
    pending = require_pending(db, auth.business_id, pending_id)
    commit = commit_pending(
        db, pending, idempotency_key, actor=str(auth.user_id)
    )
    return CommitOut.model_validate(commit)


@router.post("/{pending_id}/reject", response_model=PendingOut)
def reject(
    pending_id: UUID,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PendingOut:
    row = reject_pending(db, auth.business_id, pending_id)
    db.commit()
    return PendingOut.model_validate(row)

