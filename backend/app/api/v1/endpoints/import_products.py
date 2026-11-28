"""CSV/Excel product import (Phase 7)."""

from fastapi import APIRouter

router = APIRouter()


@router.post("/products")
def import_products() -> dict:
    """CSV/Excel; dry_run=true returns row-level preview as pending action."""
    return {"status": "stub", "note": "implemented in Phase 7"}
