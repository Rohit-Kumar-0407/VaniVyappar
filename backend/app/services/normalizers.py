"""Deterministic number, unit, date/time normalizers.

All quantities are Decimal. Never float. These functions never guess: on
ambiguity they return a 'blank' result with candidates attached.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any
from zoneinfo import ZoneInfo

# ---------------------------------------------------------------------------
# Number words (Hindi / Hinglish / English)
# ---------------------------------------------------------------------------

HINDI_NUMBERS: dict[str, Decimal] = {
    # units
    "ek": Decimal(1), "do": Decimal(2), "teen": Decimal(3), "char": Decimal(4),
    "paanch": Decimal(5), "panch": Decimal(5), "cheh": Decimal(6), "chhe": Decimal(6),
    "saat": Decimal(7), "aath": Decimal(8), "nau": Decimal(9), "das": Decimal(10),
    # teens
    "gyarah": Decimal(11), "baarh": Decimal(12), "terah": Decimal(13), "chaudah": Decimal(14),
    "pandrah": Decimal(15), "solah": Decimal(16), "satrah": Decimal(17), "atharah": Decimal(18),
    "unnees": Decimal(19), "bees": Decimal(20),
    # tens
    "tees": Decimal(30), "chalis": Decimal(40), "pachas": Decimal(50), "saath": Decimal(60),
    "sattar": Decimal(70), "assi": Decimal(80), "nabbe": Decimal(90),
    # hundreds / thousands / lakhs
    "sau": Decimal(100), "hazaar": Decimal(1000), "hazar": Decimal(1000),
    "lakh": Decimal(100000),
}

# Fractional / special forms
SPECIAL_NUMBERS: dict[str, Decimal] = {
    "aadha": Decimal("0.5"), "adha": Decimal("0.5"), "half": Decimal("0.5"),
    "dedh": Decimal("1.5"), "dhai": Decimal("2.5"),
    "sava": Decimal("1.25"), "saava": Decimal("1.25"),
    "paune": Decimal("0.75"), "pauna": Decimal("0.75"),
    # "dedh sau" = 150, "dhai sau" = 250 handled by multiplier logic
}

# Devanagari digits -> Arabic
DEVANAGARI_DIGITS = str.maketrans(
    "०१२३४५६७८९", "0123456789"
)

UNIT_ALIASES: dict[str, str] = {
    # base unit
    "packet": "packet", "packets": "packet", "paacket": "packet",
    # carton / peti
    "carton": "carton", "cartons": "carton", "peti": "carton", "petis": "carton",
    # dozen
    "dozen": "dozen", "dozens": "dozen",
    # weight
    "kg": "kg", "kgs": "kg", "kilogram": "kg", "kilograms": "kg", "kilogramme": "kg",
    "quintal": "quintal", "quintals": "quintal",
}

# spoken unit -> canonical unit key
SPOKEN_UNIT = {
    "packet": "packet", "packets": "packet",
    "carton": "carton", "cartons": "carton", "peti": "carton", "petis": "carton",
    "dozen": "dozen", "dozens": "dozen",
    "kg": "kg", "kgs": "kg", "kilogram": "kg", "kilograms": "kg",
    "quintal": "quintal", "quintals": "quintal",
}


def _strip_honorifics(text: str) -> str:
    for h in ("bhai", "bhaiya", "ji", "sahab", "sir", "madam", "seth"):
        text = re.sub(rf"\b{h}\b", "", text, flags=re.IGNORECASE)
    return text


def normalize_text(text: str) -> str:
    """Lowercase, strip punctuation/honorifics, collapse whitespace."""
    text = text.lower()
    text = _strip_honorifics(text)
    text = text.translate(DEVANAGARI_DIGITS)
    text = re.sub(r"[^\w\s]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


# ---------------------------------------------------------------------------
# Number parsing
# ---------------------------------------------------------------------------


@dataclass
class NumberResult:
    value: Decimal | None
    raw: str | None


def parse_number(text: str) -> NumberResult:
    """Parse a number expression into a Decimal.

    Supports Arabic digits, Devanagari digits, Hindi number words, and
    composite forms (do sau = 200, dedh sau = 150, paanch hazaar = 5000).
    Returns blank (value=None) if not parseable.
    """
    if text is None:
        return NumberResult(None, None)
    original = text.strip()
    # Digits must be checked on the raw text before normalize_text strips punctuation.
    digit_text = original.translate(DEVANAGARI_DIGITS)
    m = re.fullmatch(r"\d+(\.\d+)?", digit_text)
    if m:
        try:
            return NumberResult(Decimal(m.group(0)), original)
        except InvalidOperation:
            return NumberResult(None, original)

    norm = normalize_text(text)
    if not norm:
        return NumberResult(None, original)

    tokens = norm.split()
    total = Decimal(0)
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok in HINDI_NUMBERS:
            val = HINDI_NUMBERS[tok]
            # look ahead for multiplier (sau/hazaar/lakh)
            if i + 1 < len(tokens) and tokens[i + 1] in ("sau", "hazaar", "hazar", "lakh"):
                mult = HINDI_NUMBERS[tokens[i + 1]]
                total += val * mult
                i += 2
            else:
                total += val
                i += 1
        elif tok in SPECIAL_NUMBERS:
            val = SPECIAL_NUMBERS[tok]
            if i + 1 < len(tokens) and tokens[i + 1] in ("sau", "hazaar", "hazar", "lakh"):
                mult = HINDI_NUMBERS[tokens[i + 1]]
                total += val * mult
                i += 2
            else:
                total += val
                i += 1
        elif tok in ("sau", "hazaar", "hazar", "lakh"):
            # bare multiplier without preceding number => treat as the multiplier value alone
            total += HINDI_NUMBERS[tok]
            i += 1
        else:
            return NumberResult(None, original)
    return NumberResult(total, original)


# ---------------------------------------------------------------------------
# Unit + quantity normalization
# ---------------------------------------------------------------------------


@dataclass
class QuantityResult:
    quantity: Decimal | None          # quantity in spoken unit
    unit: str | None                  # canonical spoken unit
    quantity_base: Decimal | None     # quantity converted to base unit
    state: str = "blank"              # filled | needs_check | blank
    candidates: list[dict] = field(default_factory=list)
    raw_span: str | None = None


def normalize_quantity(
    qty_text: str | None,
    unit_text: str | None,
    product: Any,
) -> QuantityResult:
    """Normalize a spoken quantity+unit into base units using product_units.

    product: Product ORM object with .product_units (list of ProductUnit).
    Returns blank if product has no conversion for the spoken unit.
    """
    if qty_text is None:
        return QuantityResult(None, None, None, "blank", [], qty_text)

    num = parse_number(qty_text)
    if num.value is None:
        return QuantityResult(None, None, None, "blank", [], qty_text)

    unit = None
    if unit_text:
        unit = SPOKEN_UNIT.get(normalize_text(unit_text))

    # Determine base conversion
    factor = None
    if unit:
        for pu in getattr(product, "product_units", []) or []:
            if pu.unit.lower() == unit:
                factor = Decimal(str(pu.factor_to_base))
                break

    if factor is None:
        # product has no such unit -> blank
        return QuantityResult(
            num.value, unit, None, "blank",
            [{"id": unit or "", "label": unit or "unknown unit", "score": 1.0}],
            qty_text,
        )

    quantity_base = (num.value * factor).quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)
    return QuantityResult(num.value, unit, quantity_base, "filled", [], qty_text)


# ---------------------------------------------------------------------------
# Date / time normalization
# ---------------------------------------------------------------------------

BUSINESS_DAY_PARTS: dict[str, tuple[time, time]] = {
    "subah": (time(6, 0), time(12, 0)),
    "dopahar": (time(12, 0), time(16, 0)),
    "shaam": (time(16, 0), time(20, 0)),
    "raat": (time(20, 0), time(23, 59)),
}

HINDI_DAYS: dict[str, int] = {
    "aaj": 0, "today": 0,
    "kal": 1, "tomorrow": 1,
    "parso": 2, "day after tomorrow": 2,
}


def _now_in_tz(tz_name: str) -> datetime:
    return datetime.now(ZoneInfo(tz_name))


def parse_datetime_expr(
    text: str | None,
    business_tz: str = "Asia/Kolkata",
    business_start: time = time(9, 0),
    business_end: time = time(21, 0),
    is_scheduling: bool = True,
) -> dict[str, Any]:
    """Parse a date/time expression.

    Returns a dict:
      { state: 'filled'|'needs_check'|'blank', value: datetime|None,
        candidates: [...], raw_span: str|None }
    """
    result: dict[str, Any] = {
        "state": "blank",
        "value": None,
        "candidates": [],
        "raw_span": text,
    }
    if text is None:
        return result

    norm = normalize_text(text)
    tz = ZoneInfo(business_tz)
    now = _now_in_tz(business_tz)

    # Explicit "before X AM/PM" -> window_end
    before_m = re.search(r"before\s+(\d{1,2})\s*(am|pm)?", norm)
    tak_m = re.search(r"(\d{1,2})\s*baje\s*tak", norm)
    m = before_m or tak_m
    if m is not None:
        hour = int(m.group(1))
        ampm = m.group(2)
        # result date = today (scheduling) ; value is window_end datetime
        base = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if ampm == "pm" and hour != 12:
            hour += 12
        if ampm == "am" and hour == 12:
            hour = 0
        dt = base.replace(hour=hour, minute=0, tzinfo=tz)
        if dt <= now:
            dt += timedelta(days=1)
        result["state"] = "filled"
        result["value"] = dt
        return result

    # Bare "X baje" with no AM/PM -> resolve within business hours if unique
    bare_m = re.search(r"(\d{1,2})\s*baje\b", norm)
    if bare_m and not before_m and not tak_m:
        hour = int(bare_m.group(1))
        candidates = []
        for h in (hour, hour + 12 if hour < 12 else hour):
            h = h % 24
            if business_start <= time(h) < business_end:
                candidates.append(h)
        if len(candidates) == 1:
            base = now.replace(hour=0, minute=0, second=0, microsecond=0)
            dt = base.replace(hour=candidates[0], tzinfo=tz)
            if dt <= now:
                dt += timedelta(days=1)
            result["state"] = "filled"
            result["value"] = dt
            return result
        result["state"] = "blank"
        result["candidates"] = [
            {"label": f"{hour} AM", "score": 0.5},
            {"label": f"{hour} PM", "score": 0.5},
        ]
        return result

    # Day-part word
    for part, (st, _en) in BUSINESS_DAY_PARTS.items():
        if part in norm:
            base = now.replace(hour=0, minute=0, second=0, microsecond=0)
            # default to today if in future else tomorrow
            dt = base.replace(hour=st.hour, minute=st.minute, tzinfo=tz)
            if dt <= now:
                dt += timedelta(days=1)
            result["state"] = "filled"
            result["value"] = dt
            return result

    # Relative days: kal / parso / aaj
    for day_name, offset in HINDI_DAYS.items():
        if day_name in norm:
            base = now.replace(hour=0, minute=0, second=0, microsecond=0)
            dt = base + timedelta(days=offset)
            dt = dt.replace(hour=business_start.hour, minute=business_start.minute, tzinfo=tz)
            if is_scheduling and dt <= now:
                dt += timedelta(days=1)
            result["state"] = "filled"
            result["value"] = dt
            return result

    # If undecidable, return blank with both candidates (future/past)
    result["state"] = "blank"
    result["candidates"] = [
        {"label": "today", "score": 0.5},
        {"label": "tomorrow", "score": 0.5},
    ]
    return result
