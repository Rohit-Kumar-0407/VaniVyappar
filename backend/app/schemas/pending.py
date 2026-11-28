"""Pending action (draft) request/response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.action import PendingPayload


class PendingCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payload: PendingPayload
    mode: str = Field(default="large", pattern="^(short|large)$")
    transcript_id: UUID | None = None
    auto_confirm_eligible: bool = False


class PendingPatchRequest(BaseModel):
    """Optimistic concurrency: the edit is rejected if version has moved."""

    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(ge=1)
    payload: PendingPayload
    summary: str | None = None


class PendingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    business_id: UUID
    payload: dict
    summary: str
    mode: str
    status: str
    auto_confirm_eligible: bool
    transcript_id: UUID | None
    version: int
    expires_at: datetime | None
    created_at: datetime
    updated_at: datetime
