"""Pydantic v2 schemas for the intent parse result.

The model only parses: it produces structured intents with field states.
All validation, normalization, entity matching, and stock math happen in
deterministic code downstream.
"""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field as PydanticField


class Field(BaseModel):
    """A single parsed field with its resolution state."""

    model_config = ConfigDict(from_attributes=True)

    value: Any = None
    state: str  # filled | needs_check | blank
    confidence: float = 0.0
    source: str = "spoken"  # spoken | carried_over | inferred_from_data
    candidates: list[dict[str, Any]] = PydanticField(default_factory=list)
    raw_span: str | None = None


class Intent(BaseModel):
    """A single parsed intent."""

    model_config = ConfigDict(from_attributes=True)

    type: str  # add_stock | create_order | edit_order | check_stock | list_orders | list_deliveries | undo_last
    fields: dict[str, Field] = PydanticField(default_factory=dict)
    issues: list[str] = PydanticField(default_factory=list)


class ParseResult(BaseModel):
    """Top-level parse result."""

    model_config = ConfigDict(from_attributes=True)

    transcript_id: UUID | None = None
    language: str
    intents: list[Intent] = PydanticField(default_factory=list)


# Intent field requirements (required / optional)
INTENT_FIELD_SCHEMA: dict[str, dict[str, list[str]]] = {
    "add_stock": {
        "required": ["product", "quantity", "unit"],
        "optional": [],
    },
    "create_order": {
        "required": ["customer"],
        "optional": ["items", "delivery_date", "delivery_time", "delivery_window_end"],
    },
    "edit_order": {
        "required": ["order_ref"],
        "optional": ["changes"],
    },
    "check_stock": {
        "required": ["product"],
        "optional": ["low_flag"],
    },
    "list_orders": {
        "required": [],
        "optional": ["status", "customer"],
    },
    "list_deliveries": {
        "required": [],
        "optional": ["date_from", "date_to"],
    },
    "undo_last": {
        "required": [],
        "optional": [],
    },
}


def required_fields(intent_type: str) -> list[str]:
    return INTENT_FIELD_SCHEMA.get(intent_type, {}).get("required", [])


def optional_fields(intent_type: str) -> list[str]:
    return INTENT_FIELD_SCHEMA.get(intent_type, {}).get("optional", [])


def is_mutating(intent_type: str) -> bool:
    return intent_type in {"add_stock", "create_order", "edit_order"}


def is_read_only(intent_type: str) -> bool:
    return intent_type in {"check_stock", "list_orders", "list_deliveries"}
