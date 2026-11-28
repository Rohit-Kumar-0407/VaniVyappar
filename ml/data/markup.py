"""Compact inline markup for hand-written labeled utterances.

Example: "{PRODUCT|Oil 1L} {QTY|do} {UNIT|peti} bhej do"
becomes plain text plus character-offset spans for the baseline tagger.

The golden set uses the same markup but is never fed to training or tuning.
"""

from __future__ import annotations

import re
from typing import Any

_TOKEN = re.compile(r"\{([A-Z_]+)\|([^{}]+)\}")
_CONNECTOR = re.compile(r"(?:\s+(?:aur|and|phir|then|also| साथ\s+ही|along\s+with)\s+|,\s*)", re.IGNORECASE)


def parse_markup(marked: str) -> tuple[str, list[dict[str, Any]]]:
    """Return (plain_text, spans) with absolute character offsets."""
    spans: list[dict[str, Any]] = []
    out: list[str] = []
    cursor = 0
    pos = 0
    for match in _TOKEN.finditer(marked):
        prefix = marked[pos:match.start()]
        out.append(prefix)
        cursor += len(prefix)
        label, text = match.group(1), match.group(2)
        spans.append({
            "label": label,
            "text": text,
            "start": cursor,
            "end": cursor + len(text),
        })
        out.append(text)
        cursor += len(text)
        pos = match.end()
    out.append(marked[pos:])
    return "".join(out), spans


def _inside_spans(pos: int, spans: list[dict[str, Any]]) -> bool:
    return any(s["start"] <= pos < s["end"] for s in spans)


def _split_clauses(
    text: str, spans: list[dict[str, Any]], intents: list[str]
) -> list[dict[str, Any]]:
    """Split a compound utterance at top-level connectors, re-basing offsets."""
    if len(intents) == 1:
        return [{"intent": intents[0], "text": text, "offset": 0, "spans": spans}]
    boundaries = [
        m for m in _CONNECTOR.finditer(text) if not _inside_spans(m.start(), spans)
    ][: len(intents) - 1]
    if len(boundaries) != len(intents) - 1:
        # Cannot align reliably: keep as one multi-intent clause. The trainer
        # skips such records rather than guessing which span belongs where.
        return [{
            "intent": "+".join(intents), "text": text, "offset": 0, "spans": spans,
        }]
    parts: list[tuple[int, int]] = []
    part_start = 0
    for match in boundaries:
        parts.append((part_start, match.start()))
        part_start = match.end()
    parts.append((part_start, len(text)))
    clauses: list[dict[str, Any]] = []
    for intent, (start, end) in zip(intents, parts, strict=True):
        local = [
            {**s, "start": s["start"] - start, "end": s["end"] - start}
            for s in spans
            if start <= s["start"] and s["end"] <= end
        ]
        clauses.append({
            "intent": intent, "text": text[start:end], "offset": start,
            "spans": local,
        })
    return clauses


def to_record(
    utterance_id: str, language: str, intent: str, marked: str
) -> dict[str, Any]:
    """Convert one hand-written utterance to the common JSONL record shape."""
    text, spans = parse_markup(marked)
    clauses = _split_clauses(text, spans, intent.split("+"))
    return {
        "id": utterance_id,
        "source": "handwritten",
        "language": language,
        "text": text,
        "clauses": clauses,
    }
