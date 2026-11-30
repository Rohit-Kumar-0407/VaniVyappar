"""BIO conversion helpers that preserve exact source character offsets."""

import re
from collections.abc import Sequence
from dataclasses import dataclass

from intent_ml.labels import EDIT_ACTION_VALUES, SPAN_LABELS

_TOKEN_PATTERN = re.compile(r"\S+")


@dataclass(frozen=True)
class CharacterSpan:
    """A labeled half-open character range in the original input text."""

    label: str
    start: int
    end: int
    subtype: str | None = None


def _tokens(text: str) -> list[tuple[int, int]]:
    return [(match.start(), match.end()) for match in _TOKEN_PATTERN.finditer(text)]


def spans_to_bio(text: str, spans: Sequence[CharacterSpan]) -> list[str]:
    """Convert exact, token-aligned character spans to one BIO tag per token."""
    token_offsets = _tokens(text)
    tags = ["O"] * len(token_offsets)
    token_by_start = {start: index for index, (start, _) in enumerate(token_offsets)}
    token_by_end = {end: index for index, (_, end) in enumerate(token_offsets)}
    occupied: set[int] = set()

    for span in sorted(spans, key=lambda item: (item.start, item.end)):
        if span.label not in SPAN_LABELS:
            raise ValueError(f"Unknown span label: {span.label}")
        if span.label == "EDIT_ACTION":
            if span.subtype not in EDIT_ACTION_VALUES:
                raise ValueError("EDIT_ACTION spans require a valid subtype")
        elif span.subtype is not None:
            raise ValueError("Only EDIT_ACTION spans may have a subtype")
        if span.start < 0 or span.end <= span.start or span.end > len(text):
            raise ValueError(f"Invalid span range: [{span.start}, {span.end})")
        if span.start not in token_by_start or span.end not in token_by_end:
            raise ValueError("Span boundaries must align with non-whitespace tokens")

        first = token_by_start[span.start]
        last = token_by_end[span.end]
        indices = range(first, last + 1)
        if any(index in occupied for index in indices):
            raise ValueError("Spans must not overlap")
        entity = span.label
        if span.subtype is not None:
            entity = f"{entity}/{span.subtype}"
        for offset, index in enumerate(indices):
            tags[index] = f"{'B' if offset == 0 else 'I'}-{entity}"
            occupied.add(index)

    return tags


def bio_to_spans(text: str, tags: Sequence[str]) -> list[CharacterSpan]:
    """Convert token-aligned BIO tags back to exact half-open character ranges."""
    token_offsets = _tokens(text)
    if len(tags) != len(token_offsets):
        raise ValueError(
            f"Expected {len(token_offsets)} BIO tags for input tokens, got {len(tags)}"
        )

    spans: list[CharacterSpan] = []
    active_label: str | None = None
    active_subtype: str | None = None
    active_start = 0
    active_end = 0

    def finish_active() -> None:
        if active_label is not None:
            spans.append(
                CharacterSpan(active_label, active_start, active_end, active_subtype)
            )

    for tag, (start, end) in zip(tags, token_offsets, strict=True):
        if tag == "O":
            finish_active()
            active_label = None
            active_subtype = None
            continue

        prefix, separator, entity = tag.partition("-")
        label, subtype_separator, subtype = entity.partition("/")
        if separator != "-" or prefix not in {"B", "I"} or label not in SPAN_LABELS:
            raise ValueError(f"Invalid BIO tag: {tag}")
        if label == "EDIT_ACTION":
            if not subtype_separator or subtype not in EDIT_ACTION_VALUES:
                raise ValueError(f"Invalid EDIT_ACTION subtype in BIO tag: {tag}")
        elif subtype_separator:
            raise ValueError(f"Only EDIT_ACTION BIO tags may have a subtype: {tag}")
        if prefix == "B":
            finish_active()
            active_label = label
            active_subtype = subtype if subtype_separator else None
            active_start = start
            active_end = end
        elif active_label != label or active_subtype != (
            subtype if subtype_separator else None
        ):
            raise ValueError(f"I-{entity} must follow B-{entity} or I-{entity}")
        else:
            active_end = end

    finish_active()
    return spans
