"""Pydantic schemas for the documented ``/parse`` contract (docs/API.md)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

FieldState = Literal["filled", "needs_check", "blank"]


class ParseRequest(BaseModel):
    """A transcript plus its language hint."""

    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=4000)
    language: str = Field(min_length=1, max_length=32)


class FieldOut(BaseModel):
    """One spotted field. Values are raw span text, never resolved entities."""

    value: Any = None
    state: FieldState
    confidence: float = 0.0
    candidates: list[dict[str, Any]] = Field(default_factory=list)
    raw_span: str | None = None


class IntentOut(BaseModel):
    """A clause-level intent with advisory issues and mapped fields."""

    type: str
    issues: list[str] = Field(default_factory=list)
    fields: dict[str, FieldOut] = Field(default_factory=dict)


class ParseResponse(BaseModel):
    """The ML service response. No transcript ID or tenant data is emitted."""

    language: str
    intents: list[IntentOut] = Field(default_factory=list)


class HealthResponse(BaseModel):
    """Liveness plus the version actually loaded from the artifact."""

    status: Literal["ok"]
    model_version: str


class ModelInfoResponse(BaseModel):
    """Reported metrics from the shipped artifact's evaluation report."""

    version: str
    approach: str
    intent_accuracy_test: float
    slot_f1_test: float
