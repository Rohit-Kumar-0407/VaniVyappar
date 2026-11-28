"""Map CRF spans into the ParseResult field shape.

Ported from the legacy ``backend/app/nlp/parser.py`` *parsing* helpers
(``_span_text``, ``_all_text``, ``_quantity_fields``, ``_date_fields``,
``_fields_for``) without importing backend code. Deliberately excluded are the
business normalizers: this module emits raw span text and states only. It does
not parse decimals, canonicalize units or dates, learn tenant catalogs, or
assign tenant IDs.
"""

from __future__ import annotations

from typing import Any

from service.schemas import FieldOut, FieldState

# Advisory issues for parse output. The backend owns the authoritative
# validation rules; delivery_date is listed here because docs/API.md reports
# it as a missing issue for create_order clauses.
REQUIRED_FIELDS: dict[str, tuple[str, ...]] = {
    "add_stock": ("product", "quantity", "unit"),
    "create_order": ("customer", "delivery_date"),
    "check_stock": ("product",),
    "edit_order": ("order_ref",),
    "list_orders": (),
    "list_deliveries": (),
    "create_delivery": ("order_ref", "delivery_date"),
    "mark_delivery_done": ("delivery_id",),
    "mark_delivery_missed": ("delivery_id",),
    "undo_last": (),
}

Span = dict[str, Any]


def span_text(label: str, spans: list[Span]) -> str | None:
    """First raw text tagged with ``label``, if any."""
    for span in spans:
        if span.get("label") == label:
            return str(span["text"])
    return None


def all_text(label: str, spans: list[Span]) -> list[str]:
    """All raw texts tagged with ``label``, in character order."""
    return [str(span["text"]) for span in spans if span.get("label") == label]


def _field(
    value: Any,
    state: FieldState,
    confidence: float,
    raw: str | None,
    candidates: list[dict[str, Any]] | None = None,
) -> FieldOut:
    return FieldOut(
        value=value,
        state=state,
        confidence=round(float(confidence), 4),
        candidates=candidates or [],
        raw_span=raw,
    )


def quantity_fields(spans: list[Span], confidence: float) -> dict[str, FieldOut]:
    """Quantity and unit as spoken text; no numeric or unit normalization."""
    qty = span_text("QTY", spans)
    unit = span_text("UNIT", spans)
    return {
        "quantity": _field(
            qty, "needs_check" if qty else "blank", confidence, qty,
        ),
        "unit": _field(
            unit, "needs_check" if unit else "blank", confidence, unit,
        ),
    }


def date_fields(spans: list[Span], confidence: float) -> dict[str, FieldOut]:
    """Date/time expressions as spoken text; no calendar resolution."""
    dates = all_text("DATE_EXPR", spans)
    times = all_text("TIME_EXPR", spans)
    date_value = dates[0] if len(dates) == 1 else None
    date_candidates = [{"label": text, "score": 1.0} for text in dates]
    time_value = " ".join(times) if times else None
    time_candidates = [{"label": text, "score": 1.0} for text in times]
    return {
        "delivery_date": _field(
            date_value,
            "needs_check" if date_value else "blank",
            confidence,
            date_value,
            date_candidates if len(dates) > 1 else [],
        ),
        "delivery_time": _field(
            time_value if len(times) == 1 else None,
            "needs_check" if len(times) == 1 else "blank",
            confidence,
            time_value,
            time_candidates if len(times) > 1 else [],
        ),
        "delivery_window_end": _field(None, "blank", 0.0, None),
    }


def fields_for(intent: str, spans: list[Span], confidence: float) -> dict[str, FieldOut]:
    """Map one clause's spans to fields, mirroring the backend field names."""
    fields: dict[str, FieldOut] = {}
    products = all_text("PRODUCT", spans)
    customers = all_text("CUSTOMER", spans)
    order_refs = all_text("ORDER_REF", spans)
    statuses = all_text("STATUS_FILTER", spans)
    edits = all_text("EDIT_ACTION", spans)
    low_flags = all_text("LOW_FLAG", spans)

    def named_field(name: str, value: str | None) -> None:
        fields[name] = _field(
            value, "needs_check" if value else "blank", confidence, value,
        )

    if intent == "add_stock":
        fields.update(quantity_fields(spans, confidence))
        named_field("product", products[0] if products else None)
    elif intent == "create_order":
        named_field("customer", customers[0] if customers else None)
        quantities = all_text("QTY", spans)
        units = all_text("UNIT", spans)
        lines: list[dict[str, str]] = []
        for index, product in enumerate(products):
            line = {"product": product}
            if index < len(quantities):
                line["quantity"] = quantities[index]
            if index < len(units):
                line["unit"] = units[index]
            lines.append(line)
        fields["items"] = _field(
            lines, "needs_check" if lines else "blank", confidence, None,
        )
        fields.update(date_fields(spans, confidence))
    elif intent == "check_stock":
        named_field("product", products[0] if products else None)
        low = bool(low_flags)
        fields["low_flag"] = _field(
            low, "filled" if low else "blank", confidence,
            low_flags[0] if low_flags else None,
        )
    elif intent == "list_orders":
        named_field("status", statuses[0] if statuses else None)
        named_field("customer", customers[0] if customers else None)
    elif intent == "list_deliveries":
        named_field("date_from", span_text("DATE_EXPR", spans))
        fields["date_to"] = _field(None, "blank", 0.0, None)
    elif intent == "edit_order":
        named_field("order_ref", order_refs[0] if order_refs else None)
        changes: dict[str, Any] = {
            "action": edits[0] if edits else None,
            "product": products[0] if products else None,
        }
        changes.update({
            key: value.value
            for key, value in quantity_fields(spans, confidence).items()
        })
        fields["changes"] = _field(
            changes,
            "needs_check" if products or edits else "blank",
            confidence,
            None,
        )
    elif intent == "create_delivery":
        named_field("order_ref", order_refs[0] if order_refs else None)
        fields.update(date_fields(spans, confidence))
        named_field("customer", customers[0] if customers else None)
    elif intent in ("mark_delivery_done", "mark_delivery_missed"):
        named_field("customer", customers[0] if customers else None)
        named_field("quantity", span_text("QTY", spans))
        fields["delivery_id"] = _field(None, "blank", 0.0, None)
    return fields


def issues_for(intent: str, fields: dict[str, FieldOut]) -> list[str]:
    """Advisory missing-field issues; never a resolution or a default."""
    return [
        f"missing {name}"
        for name in REQUIRED_FIELDS.get(intent, ())
        if name not in fields or fields[name].state == "blank"
    ]
