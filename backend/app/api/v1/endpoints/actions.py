"""POST /v1/actions - UI-only actions -> pending action (Phase 6)."""

from fastapi import APIRouter

router = APIRouter()


@router.post("")
def ui_action() -> dict:
    return {"status": "stub", "note": "implemented in Phase 6"}
