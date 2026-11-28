"""Daily summary endpoint (Phase 7)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/daily")
def daily_summary() -> dict:
    return {"status": "stub", "note": "implemented in Phase 7"}
