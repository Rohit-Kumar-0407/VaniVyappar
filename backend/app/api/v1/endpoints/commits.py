"""Commit endpoints (Phase 3)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_commits() -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.get("/{commit_id}")
def get_commit(commit_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.post("/{commit_id}/undo")
def undo_commit(commit_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}
