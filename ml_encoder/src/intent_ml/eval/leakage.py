"""Leakage checks that are the only production utilities allowed to read golden."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from intent_ml.data.build import normalize_for_leakage
from intent_ml.markup import MarkupError, parse_markup


def _golden_text(row: dict[str, Any], path: Path, line: int) -> str:
    clauses = row.get("clauses")
    if not isinstance(clauses, list) or not clauses:
        raise ValueError(
            f"{path}:{line}: golden record clauses must be a non-empty list"
        )
    plain_text: list[str] = []
    for index, clause in enumerate(clauses, start=1):
        if not isinstance(clause, dict) or not isinstance(clause.get("marked"), str):
            raise ValueError(f"{path}:{line}: golden clause {index} has invalid markup")
        try:
            plain_text.append(parse_markup(clause["marked"]).text)
        except MarkupError as error:
            raise ValueError(
                f"{path}:{line}: golden clause {index}: {error}"
            ) from error
    return " ".join(plain_text)


def find_golden_leakage(
    golden_path: Path, processed_paths: list[Path]
) -> list[dict[str, str]]:
    """Find normalized golden utterances present in any generated data split."""
    golden_texts: dict[str, str] = {}
    with golden_path.open(encoding="utf-8") as source:
        for line, raw in enumerate(source, start=1):
            if not raw.strip():
                continue
            row = json.loads(raw)
            if not isinstance(row, dict):
                raise ValueError(
                    f"{golden_path}:{line}: each JSONL row must be an object"
                )
            utterance = _golden_text(row, golden_path, line)
            normalized = normalize_for_leakage(utterance)
            if normalized:
                golden_texts.setdefault(normalized, str(row.get("id", line)))

    leaks: list[dict[str, str]] = []
    for processed_path in processed_paths:
        with processed_path.open(encoding="utf-8") as source:
            for line, raw in enumerate(source, start=1):
                if not raw.strip():
                    continue
                row = json.loads(raw)
                if not isinstance(row, dict) or not isinstance(row.get("text"), str):
                    raise ValueError(
                        f"{processed_path}:{line}: processed row must contain text"
                    )
                normalized = normalize_for_leakage(row["text"])
                golden_id = golden_texts.get(normalized)
                if golden_id is not None:
                    leaks.append(
                        {
                            "golden_id": golden_id,
                            "processed_id": str(row.get("id", line)),
                            "split": processed_path.stem,
                        }
                    )
    return leaks
