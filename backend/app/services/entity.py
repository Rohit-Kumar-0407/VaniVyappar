"""Deterministic entity resolution (products & customers).

Normalize case/punctuation, strip honorifics, transliterate Devanagari <-> Roman
into a phonetic name_key, then match: exact -> alias -> fuzzy (rapidfuzz) on key.
If top two within MARGIN -> blank with candidates. Never auto-create.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from rapidfuzz import fuzz, process

from app.services.normalizers import normalize_text


@dataclass
class EntityMatch:
    id: str | None
    label: str | None
    score: float
    state: str  # filled | needs_check | blank
    candidates: list[dict[str, Any]]


# Basic Devanagari -> Roman transliteration for common name characters.
# Keeps it deterministic and dependency-light.
DEVANAGARI_TO_ROMAN: dict[str, str] = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "oo",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
    "ष": "sh", "स": "s", "ह": "h", "क्ष": "ksh", "त्र": "tr", "ज्ञ": "gy",
    "ा": "a", "ि": "i", "ी": "ii", "ु": "u", "ू": "oo",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
    "्": "", "ं": "n", "ः": "h",  # noqa: RUF001
    "0": "0", "1": "1", "2": "2", "3": "3", "4": "4", "5": "5",
    "6": "6", "7": "7", "8": "8", "9": "9",
}


def transliterate(text: str) -> str:
    """Transliterate Devanagari to Roman (best-effort, deterministic)."""
    return "".join(DEVANAGARI_TO_ROMAN.get(ch, ch) for ch in text)


def name_key(text: str) -> str:
    """Build a normalized phonetic key for matching."""
    text = normalize_text(text)
    text = transliterate(text)
    text = re.sub(r"[^a-z0-9\s]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


@dataclass
class ResolutionContext:
    margin: float = 0.15


def resolve_entity(
    spoken: str | None,
    candidates: list[dict[str, Any]],
    margin: float = 0.15,
) -> EntityMatch:
    """Resolve a spoken name to an entity.

    candidates: list of {id, label, name_key, aliases[]}
    Returns EntityMatch with state filled/blank and ranked candidates.
    """
    if spoken is None:
        return EntityMatch(None, None, 0.0, "blank", [])

    key = name_key(spoken)

    # exact match on key
    exact = [c for c in candidates if c.get("name_key") == key]
    if len(exact) == 1:
        c = exact[0]
        return EntityMatch(c["id"], c["label"], 1.0, "filled", [])
    if len(exact) > 1:
        return EntityMatch(
            None, None, 0.0, "blank",
            [{"id": c["id"], "label": c["label"], "score": 1.0} for c in exact],
        )

    # alias match
    alias_hits = []
    for c in candidates:
        for alias in c.get("aliases", []) or []:
            if name_key(alias) == key:
                alias_hits.append(c)
                break
    if len(alias_hits) == 1:
        c = alias_hits[0]
        return EntityMatch(c["id"], c["label"], 0.95, "filled", [])
    if len(alias_hits) > 1:
        return EntityMatch(
            None, None, 0.0, "blank",
            [{"id": c["id"], "label": c["label"], "score": 0.95} for c in alias_hits],
        )

    # fuzzy on name_key
    choices = [(c["id"], c.get("name_key") or name_key(c["label"])) for c in candidates]
    if choices:
        matches = process.extract(
            key, [c[1] for c in choices], scorer=fuzz.ratio, limit=5
        )
        # map back
        scored: list[dict[str, Any]] = []
        for _match_text, score, _idx in matches:
            score_0_1 = score / 100.0
            cand_id = choices[_idx][0] if _idx < len(choices) else None
            cand_label = next((c["label"] for c in candidates if c["id"] == cand_id), "")
            scored.append({"id": cand_id, "label": cand_label, "score": round(score_0_1, 4)})

        scored.sort(key=lambda x: float(x["score"]), reverse=True)
        top = scored[0]
        second = scored[1] if len(scored) > 1 else None
        top_score = float(top["score"])

        if top_score >= 0.90:
            second_score = float(second["score"]) if second else 0.0
            if second is None or (top_score - second_score) >= margin:
                return EntityMatch(
                    top["id"], top["label"], top_score, "filled", []
                )
            # within margin -> ambiguous
            return EntityMatch(
                None, None, top_score, "blank",
                [top, second] if second else [top],
            )
        # low confidence -> blank
        return EntityMatch(None, None, top_score, "blank", scored[:3])

    return EntityMatch(None, None, 0.0, "blank", [])


def resolve_product(
    spoken: str | None,
    products: list[dict[str, Any]],
    margin: float = 0.15,
) -> EntityMatch:
    return resolve_entity(spoken, products, margin)


def resolve_customer(
    spoken: str | None,
    customers: list[dict[str, Any]],
    margin: float = 0.15,
) -> EntityMatch:
    return resolve_entity(spoken, customers, margin)
