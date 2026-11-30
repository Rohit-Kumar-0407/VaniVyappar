"""Split at punctuation and connectors followed by train-derived command starters."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

_SEQUENTIAL_CONNECTOR = re.compile(
    r"\b(?:then|phir|fir|afterwards|after that|uske baad)\b|"
    r"फिर|उसके बाद|इसके बाद",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Segment:
    start: int
    end: int


class RuleClauseSegmenter:
    """Split at punctuation and connectors followed by a known command starter."""

    def __init__(
        self,
        connectors: dict[str, list[str]],
        command_starters: Mapping[str, Sequence[str]] | None = None,
    ) -> None:
        self._connectors = {
            language: sorted(
                {value.strip() for value in values if value.strip()},
                key=lambda value: (-len(value), value.casefold()),
            )
            for language, values in connectors.items()
        }
        self._command_starters = {
            language: {
                tuple(re.findall(r"\w+", value.casefold())[:2])
                for value in values
                if re.findall(r"\w+", value.casefold())
            }
            for language, values in (command_starters or {}).items()
        }

    @classmethod
    def from_jsonl(
        cls,
        path: Path,
        command_starters: Mapping[str, Sequence[str]] | None = None,
    ) -> RuleClauseSegmenter:
        connectors: dict[str, list[str]] = {}
        with path.open(encoding="utf-8") as source:
            for line_number, raw in enumerate(source, start=1):
                if not raw.strip():
                    continue
                row = json.loads(raw)
                if (
                    isinstance(row, dict)
                    and isinstance(row.get("lang"), str)
                    and isinstance(row.get("text"), str)
                ):
                    connectors.setdefault(row["lang"], []).append(row["text"])
                else:
                    raise ValueError(
                        f"{path}:{line_number}: expected text and lang strings"
                    )
        return cls(connectors, command_starters)

    def _is_command_start(self, text: str, language: str) -> bool:
        words = tuple(
            match.group().casefold() for match in re.finditer(r"\w+", text)
        )
        if not words:
            return False
        starters = self._command_starters.get(language, set())
        if language == "mixed":
            starters = set().union(*self._command_starters.values())
        return any(
            len(starter) <= len(words) and words[: len(starter)] == starter
            for starter in starters
        )

    def segment(self, text: str, language: str) -> list[Segment]:
        if not text.strip():
            return []
        connectors = self._connectors.get(language, [])
        if language == "mixed":
            connectors = [
                phrase
                for phrases in self._connectors.values()
                for phrase in phrases
            ]
        connector_patterns = [
            re.compile(rf"(?<!\w){re.escape(phrase)}(?!\w)", re.IGNORECASE)
            for phrase in connectors
        ]
        cuts: list[tuple[int, int, int]] = []
        for pattern in connector_patterns:
            for match in pattern.finditer(text):
                if (
                    text[:match.start()].strip()
                    and text[match.end():].strip()
                    and _SEQUENTIAL_CONNECTOR.search(match.group()) is not None
                    and self._is_command_start(text[match.end():], language)
                ):
                    cuts.append((match.start(), match.end(), match.start()))
        cuts.extend(
            (match.start(), match.end(), match.end())
            for match in re.finditer(r"[.!?।]+(?:\s+|$)", text)
            if text[:match.start()].strip()
            and text[match.end():].strip()
            and self._is_command_start(text[match.end():], language)
        )
        cuts.sort(key=lambda item: (item[0], -(item[1] - item[0])))

        segments: list[Segment] = []
        cursor = 0
        for start, end, left_end in cuts:
            right_start = end
            while right_start < len(text) and text[right_start].isspace():
                right_start += 1
            left_start = cursor
            while left_start < left_end and text[left_start].isspace():
                left_start += 1
            left = text[left_start:left_end].rstrip()
            if right_start > cursor and start >= cursor:
                if left:
                    segments.append(Segment(left_start, left_start + len(left)))
                cursor = right_start
        tail_start = cursor
        while tail_start < len(text) and text[tail_start].isspace():
            tail_start += 1
        tail_end = len(text.rstrip())
        if tail_start < tail_end:
            segments.append(Segment(tail_start, tail_end))
        if not segments:
            return [Segment(0, len(text.rstrip()))]
        return segments
