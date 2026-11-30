"""Version-one label schema for raw clause and span extraction."""

from typing import Final, Literal

INTENTS: Final = (
    "add_stock",
    "create_order",
    "edit_order",
    "check_stock",
    "list_orders",
    "list_deliveries",
    "undo_last",
    "other",
)

SPAN_LABELS: Final = (
    "PRODUCT",
    "CUSTOMER",
    "QTY",
    "UNIT",
    "DATE_EXPR",
    "TIME_EXPR",
    "ORDER_REF",
    "EDIT_ACTION",
    "STATUS_FILTER",
    "LOW_FLAG",
)

EDIT_ACTION_VALUES: Final = (
    "add_item",
    "remove_item",
    "set_quantity",
    "reschedule",
    "cancel",
)

LANGUAGES: Final = ("hi", "hinglish", "en", "mixed")

Intent = Literal[
    "add_stock",
    "create_order",
    "edit_order",
    "check_stock",
    "list_orders",
    "list_deliveries",
    "undo_last",
    "other",
]
SpanLabel = Literal[
    "PRODUCT",
    "CUSTOMER",
    "QTY",
    "UNIT",
    "DATE_EXPR",
    "TIME_EXPR",
    "ORDER_REF",
    "EDIT_ACTION",
    "STATUS_FILTER",
    "LOW_FLAG",
]
LanguageCode = Literal["hi", "hinglish", "en", "mixed"]

IntentValue = Intent
SpanLabelValue = SpanLabel
LanguageValue = LanguageCode
