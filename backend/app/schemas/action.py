"""Normalized action specifications stored in a pending action's payload.

The intent model never produces these directly: deterministic code validates
and normalizes parse fields into these specs. Commit/undo code consumes only
these specs, so all writes remain auditable and reproducible.
"""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class _Action(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AddStockAction(_Action):
    type: Literal["add_stock"] = "add_stock"
    product_id: UUID
    quantity_base: Decimal
    unit: str


class OrderLineSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: UUID
    quantity_base: Decimal
    unit: str


class CreateOrderAction(_Action):
    type: Literal["create_order"] = "create_order"
    customer_id: UUID
    items: list[OrderLineSpec] = Field(default_factory=list)
    delivery_date: datetime | None = None
    delivery_time: str | None = None
    delivery_window_end: str | None = None


class CancelOrderAction(_Action):
    type: Literal["cancel_order"] = "cancel_order"
    order_id: UUID


class CreateDeliveryAction(_Action):
    type: Literal["create_delivery"] = "create_delivery"
    order_id: UUID
    scheduled_for: datetime
    window_end: datetime | None = None
    notes: str | None = None


class MarkDeliveryDoneAction(_Action):
    type: Literal["mark_delivery_done"] = "mark_delivery_done"
    delivery_id: UUID
    quantities: dict[UUID, Decimal] = Field(default_factory=dict)


class MarkDeliveryMissedAction(_Action):
    type: Literal["mark_delivery_missed"] = "mark_delivery_missed"
    delivery_id: UUID


class CheckStockAction(_Action):
    type: Literal["check_stock"] = "check_stock"
    product_id: UUID


class ListOrdersAction(_Action):
    type: Literal["list_orders"] = "list_orders"
    status: str | None = None
    customer_id: UUID | None = None


class ListDeliveriesAction(_Action):
    type: Literal["list_deliveries"] = "list_deliveries"
    date_from: datetime | None = None
    date_to: datetime | None = None


ActionSpec = Annotated[
    AddStockAction | CreateOrderAction | CancelOrderAction | CreateDeliveryAction | MarkDeliveryDoneAction | MarkDeliveryMissedAction | CheckStockAction | ListOrdersAction | ListDeliveriesAction,
    Field(discriminator="type"),
]

MUTATING_ACTION_TYPES = frozenset(
    {
        "add_stock",
        "create_order",
        "cancel_order",
        "create_delivery",
        "mark_delivery_done",
        "mark_delivery_missed",
    }
)


class PendingPayload(BaseModel):
    """Everything needed to commit a reviewed draft."""

    model_config = ConfigDict(extra="forbid")

    actions: list[ActionSpec] = Field(default_factory=list)
    language: str = "en"
    notes: str | None = None
