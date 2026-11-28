"""Deliveries endpoints (Phase 2)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_deliveries() -> dict:
    return {"status": "stub", "note": "implemented in Phase 2"}
