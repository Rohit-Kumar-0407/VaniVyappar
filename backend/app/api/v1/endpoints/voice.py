"""POST /v1/voice - multipart audio -> transcript + pending action (Phase 5)."""

from fastapi import APIRouter

router = APIRouter()


@router.post("")
def transcribe_voice() -> dict:
    """multipart audio, mode, language_hint -> transcript + pending action, or read-only results."""
    return {"status": "stub", "note": "implemented in Phase 5"}
