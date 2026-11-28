"""Pending action endpoints (Phase 3)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_pending() -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.get("/{pending_id}")
def get_pending(pending_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.patch("/{pending_id}")
def patch_pending(pending_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.post("/{pending_id}/reparse")
def reparse(pending_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 5"}


@router.post("/{pending_id}/append")
def append(pending_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 5"}


@router.post("/{pending_id}/confirm")
def confirm(pending_id: str) -> dict:
    """Idempotency-Key header -> atomic commit."""
    return {"status": "stub", "note": "implemented in Phase 3"}


@router.post("/{pending_id}/reject")
def reject(pending_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 3"}
