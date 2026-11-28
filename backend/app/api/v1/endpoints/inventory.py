"""Inventory endpoints (Phase 2)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_inventory():
    return {"status": "stub", "note": "implemented in Phase 2"}


@router.get("/low")
def low_stock():
    return {"status": "stub", "note": "implemented in Phase 2"}
