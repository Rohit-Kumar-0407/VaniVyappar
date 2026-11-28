"""API v1 router aggregator."""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    actions,
    auth,
    commits,
    deliveries,
    import_products,
    inventory,
    orders,
    pending,
    summary,
    text,
    voice,
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(voice.router, prefix="/voice", tags=["voice"])
api_router.include_router(text.router, prefix="/text", tags=["text"])
api_router.include_router(pending.router, prefix="/pending", tags=["pending"])
api_router.include_router(actions.router, prefix="/actions", tags=["actions"])
api_router.include_router(commits.router, prefix="/commits", tags=["commits"])
api_router.include_router(inventory.router, prefix="/inventory", tags=["inventory"])
api_router.include_router(orders.router, prefix="/orders", tags=["orders"])
api_router.include_router(deliveries.router, prefix="/deliveries", tags=["deliveries"])
api_router.include_router(summary.router, prefix="/summary", tags=["summary"])
api_router.include_router(import_products.router, prefix="/import", tags=["import"])
