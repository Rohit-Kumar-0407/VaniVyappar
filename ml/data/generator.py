"""Deterministic synthetic training-data generator.

Produces labeled utterances in Devanagari Hindi, Roman Hinglish, and English:
templates x gazetteers x number/unit/date expressions x speech-style noise x
compound multi-intent utterances. Hand-written seed utterances are merged into
train only. The golden set is written separately and never used for training,
threshold tuning, or model selection.

Run: python -m data.generator   (from ml/)
"""

from __future__ import annotations

import json
import random
import re
from pathlib import Path
from typing import Any

from data import gazetteers, golden, seed, templates
from data.markup import to_record

ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "data" / "generated"
SEED_RANDOM = 20260101
SPLIT_RATIOS = (0.70, 0.15, 0.15)
_SLOT = re.compile(r"<([A-Z_]+):([a-z_]+)>")

GAZ_BY_KEY = {
    "products": gazetteers.PRODUCTS,
    "customers": gazetteers.CUSTOMERS,
    "quantities": {"hi": gazetteers.QUANTITIES, "hi_en": gazetteers.QUANTITIES,
                   "en": gazetteers.QUANTITIES},
    "units": gazetteers.UNITS,
    "date": gazetteers.DATE_EXPR,
    "time": gazetteers.TIME_EXPR,
    "order": gazetteers.ORDER_REF,
    "status": gazetteers.STATUS_FILTER,
}


def _pick(lang: str, key: str, rng: random.Random) -> str:
    table = GAZ_BY_KEY[key]
    values = table.get(lang) or table.get("hi_en") or table["en"]
    return rng.choice(values)


def _render(template: templates.Template, rng: random.Random) -> dict[str, Any]:
    """Render one template into text with absolute character-offset spans."""
    pieces: list[str] = []
    spans: list[dict[str, Any]] = []
    cursor = 0
    for part in template.parts:
        if pieces:
            pieces.append(" ")
            cursor += 1
        match = _SLOT.fullmatch(part)
        if match:
            label, key = match.groups()
            value = _pick(template.language, key, rng)
            spans.append({
                "label": label,
                "text": value,
                "start": cursor,
                "end": cursor + len(value),
            })
        else:
            value = part
        pieces.append(value)
        cursor += len(value)
    text = "".join(pieces)

    # Speech-style noise: leading/trailing fillers shift all span offsets.
    if rng.random() < 0.18:
        filler = rng.choice(gazetteers.FILLERS[template.language])
        text = f"{filler} {text}"
        for span in spans:
            span["start"] += len(filler) + 1
            span["end"] += len(filler) + 1
    if rng.random() < 0.10:
        text = f"{text} {rng.choice(['okay', 'theek hai', 'accha'])}"
    return {
        "text": text,
        "language": template.language,
        "intent": template.intent,
        "family": template.family,
        "spans": spans,
    }


def _split_for(index: int) -> str:
    """Deterministic 70/15/15 split by rendered example, not by template.

    Each template contributes examples to all three splits, so held-out accuracy
    measures generalization to new values of familiar phrasings. The hand-written
    golden set uses different phrasings entirely and remains report-only.
    """
    bucket = index % 20
    if bucket < int(20 * SPLIT_RATIOS[0]):
        return "train"
    if bucket < int(20 * (SPLIT_RATIOS[0] + SPLIT_RATIOS[1])):
        return "dev"
    return "test"


def _compound(
    first: dict[str, Any], second: dict[str, Any],
    lang: str, rng: random.Random,
) -> dict[str, Any]:
    connector = rng.choice(gazetteers.CONNECTORS[lang])
    separator = connector if connector == ", " else f" {connector} "
    text = first["text"] + separator + second["text"]
    offset = len(first["text"]) + len(separator)
    return {
        "text": text,
        "language": lang,
        "intent": f"{first['intent']}+{second['intent']}",
        "family": f"{first['family']}+{second['family']}",
        "clauses": [
            {
                "intent": first["intent"], "text": first["text"], "offset": 0,
                "spans": first["spans"],
            },
            {
                "intent": second["intent"], "text": second["text"],
                "offset": offset,
                "spans": second["spans"],
            },
        ],
    }


def _write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def generate() -> None:
    """Generate train/dev/test JSONL plus handwritten/golden sets."""
    rng = random.Random(SEED_RANDOM)
    handwritten = [
        to_record(f"seed-{i:03d}", lang, intent, marked)
        for i, (lang, intent, marked) in enumerate(seed.SEED_UTTERANCES)
    ]
    golden_rows = [
        to_record(f"golden-{i:03d}", lang, intent, marked)
        for i, (lang, intent, marked) in enumerate(golden.GOLDEN_UTTERANCES)
    ]
    protected = {r["text"] for r in [*handwritten, *golden_rows]}
    seen_texts: set[str] = set(protected)
    splits: dict[str, list[dict[str, Any]]] = {"train": [], "dev": [], "test": []}
    by_split: dict[str, list[dict[str, Any]]] = {"train": [], "dev": [], "test": []}

    for template in templates.TEMPLATES:
        rendered = [_render(template, rng) for _ in range(80)]
        for i, item in enumerate(rendered):
            split = _split_for(i)
            if item["text"] in seen_texts:
                continue
            seen_texts.add(item["text"])
            by_split[split].append(item)
            splits[split].append({
                "id": f"syn-{split}-{template.family}-{i:03d}",
                "source": "synthetic",
                "family": item["family"],
                "language": item["language"],
                "text": item["text"],
                "clauses": [{
                    "intent": item["intent"], "text": item["text"], "offset": 0,
                    "spans": item["spans"],
                }],
            })

    # Compound utterances only combine templates from the same split.
    for split, items in by_split.items():
        for i in range(160):
            first, second = rng.sample(items, 2)
            if first["language"] != second["language"]:
                continue
            compound = _compound(first, second, first["language"], rng)
            if compound["text"] in seen_texts:
                continue
            seen_texts.add(compound["text"])
            splits[split].append({
                "id": f"syn-{split}-compound-{i:03d}",
                "source": "synthetic",
                "family": compound["family"],
                "language": compound["language"],
                "text": compound["text"],
                "clauses": compound["clauses"],
            })

    # Hand-written seed set: training only, never in dev/test or golden.
    splits["train"].extend(handwritten)

    for split, rows in splits.items():
        rng.shuffle(rows)
        _write_jsonl(OUTPUT_DIR / f"{split}.jsonl", rows)
    _write_jsonl(OUTPUT_DIR / "handwritten_seed.jsonl", handwritten)
    _write_jsonl(OUTPUT_DIR / "golden.jsonl", golden_rows)

    counts = {name: len(rows) for name, rows in splits.items()}
    counts["golden"] = len(golden_rows)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    generate()
