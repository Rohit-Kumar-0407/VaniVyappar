"""Orders endpoints (Phase 2)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("")
def list_orders() -> dict:
    return {"status": "stub", "note": "implemented in Phase 2"}


@router.get("/{order_id}")
def get_order(order_id: str) -> dict:
    return {"status": "stub", "note": "implemented in Phase 2"}
