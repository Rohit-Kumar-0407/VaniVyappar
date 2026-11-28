"""Commit request/response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class CommitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    business_id: UUID
    pending_action_id: UUID
    idempotency_key: str
    status: str
    applied_at: datetime | None
    undone_at: datetime | None
    summary: dict
    created_at: datetime
    updated_at: datetime


class ConfirmRequest(BaseModel):
    """Optional client-generated idempotency key override (header wins)."""

    model_config = ConfigDict(extra="forbid")

    idempotency_key: str | None = None
