"""Commit history and undo endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from app.core.auth import AuthContext, get_current_user
from app.db.session import get_db
from app.schemas.commit import CommitOut
from app.services.commit import get_commit, list_commits, undo_commit
from app.services.errors import NotFoundError

router = APIRouter()


@router.get("", response_model=list[CommitOut])
def list_commits_endpoint(
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CommitOut]:
    return [CommitOut.model_validate(c) for c in list_commits(db, auth.business_id)]


@router.get("/{commit_id}", response_model=CommitOut)
def get_commit_endpoint(
    commit_id: UUID,
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitOut:
    commit = get_commit(db, auth.business_id, commit_id)
    if commit is None:
        raise NotFoundError("commit not found")
    return CommitOut.model_validate(commit)


@router.post("/{commit_id}/undo", response_model=CommitOut)
def undo_commit_endpoint(
    commit_id: UUID,
    idempotency_key: str | None = Header(None, alias="Idempotency-Key"),
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommitOut:
    """Reverse a commit using its stored recipe; never guesses state."""
    commit = undo_commit(
        db, auth.business_id, commit_id,
        actor=str(auth.user_id), idempotency_key=idempotency_key,
    )
    return CommitOut.model_validate(commit)

