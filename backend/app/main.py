"""FastAPI application entry point."""

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.api import api_router
from app.core.config import get_settings
from app.services.errors import (
    DomainError,
    IdempotencyConflictError,
    InvalidStateError,
    NotFoundError,
    UndoNotPossibleError,
    VersionConflictError,
)

settings = get_settings()

app = FastAPI(title="VaniVyappar", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/v1")


@app.exception_handler(DomainError)
def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
    """Map expected domain failures to deterministic HTTP status codes."""
    code = status.HTTP_400_BAD_REQUEST
    if isinstance(exc, NotFoundError):
        code = status.HTTP_404_NOT_FOUND
    elif isinstance(
        exc,
        (
            VersionConflictError,
            IdempotencyConflictError,
            InvalidStateError,
            UndoNotPossibleError,
        ),
    ):
        code = status.HTTP_409_CONFLICT
    return JSONResponse(status_code=code, content={"detail": str(exc)})


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
