"""POST /v1/text - text pipeline (Phase 5). Same pipeline as /voice for typing fallback, tests, WhatsApp forwarding."""

from fastapi import APIRouter

router = APIRouter()


@router.post("")
def parse_text() -> dict:
    """text + mode + language_hint -> transcript + pending action, or read-only results."""
    return {"status": "stub", "note": "implemented in Phase 5"}
