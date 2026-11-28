"""Auth endpoints (Phase 3)."""

from fastapi import APIRouter

router = APIRouter()


@router.post("/login")
def login() -> dict:
    """phone + PIN -> short-lived access JWT + refresh token (business-scoped, rate-limited)."""
    return {"status": "stub", "note": "implemented in Phase 3"}
