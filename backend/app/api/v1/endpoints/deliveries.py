"""Deliveries endpoints (Phase 2)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_deliveries():
    return {"status": "stub", "note": "implemented in Phase 2"}
