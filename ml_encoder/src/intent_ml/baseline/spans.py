"""Linear-chain CRF span tagger using python-crfsuite."""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path

import pycrfsuite  # type: ignore[import-untyped]

from intent_ml.baseline.features import sequence_features, token_offsets
from intent_ml.bio import CharacterSpan
from intent_ml.labels import EDIT_ACTION_VALUES, SPAN_LABELS


class CrfSpanTagger:
    """Train and run a linear-chain CRF over whitespace-tokenized text."""

    def __init__(self, model_path: Path | None = None) -> None:
        self._model_path = model_path
        self._tagger = pycrfsuite.Tagger()
        self._is_open = False
        if model_path is not None and model_path.is_file():
            self._tagger.open(str(model_path))
            self._is_open = True

    def fit(
        self,
        examples: Sequence[tuple[str, Sequence[CharacterSpan]]],
        model_path: Path,
        *,
        max_iterations: int = 100,
        c1: float = 0.1,
        c2: float = 0.1,
    ) -> None:
        if not examples:
            raise ValueError("Cannot fit CRF without training examples")
        model_path.parent.mkdir(parents=True, exist_ok=True)
        trainer = pycrfsuite.Trainer(verbose=False)
        trainer.select("lbfgs")
        for name, value in (
            ("c1", c1),
            ("c2", c2),
            ("max_iterations", max_iterations),
            ("feature.possible_transitions", "true"),
        ):
            trainer.set(name, str(value))
        for text, spans in examples:
                trainer.append(
                    sequence_features(text), _spans_to_crf_tags(text, spans)
                )
        trainer.train(str(model_path))
        self._tagger = pycrfsuite.Tagger()
        self._tagger.open(str(model_path))
        self._model_path = model_path
        self._is_open = True

    def predict(self, text: str) -> list[CharacterSpan]:
        if not self._is_open:
            raise RuntimeError("CRF span tagger has not been fitted or loaded")
        offsets = token_offsets(text)
        if not offsets:
            return []
        predicted = self._tagger.tag(sequence_features(text))
        repaired = _repair_bio(predicted)
        return _tags_to_spans(repaired, offsets)


def _spans_to_crf_tags(
    text: str, spans: Sequence[CharacterSpan]
) -> list[str]:
    offsets = token_offsets(text)
    starts = {start: index for index, (start, _) in enumerate(offsets)}
    ends = {end: index for index, (_, end) in enumerate(offsets)}
    tags = ["O"] * len(offsets)
    occupied: set[int] = set()
    for span in sorted(spans, key=lambda item: (item.start, item.end)):
        if span.label not in SPAN_LABELS:
            raise ValueError(f"Unknown span label: {span.label}")
        if span.label == "EDIT_ACTION":
            if span.subtype not in EDIT_ACTION_VALUES:
                raise ValueError("EDIT_ACTION spans require a valid subtype")
        elif span.subtype is not None:
            raise ValueError("Only EDIT_ACTION spans may have a subtype")
        if span.start not in starts or span.end not in ends:
            raise ValueError("Span boundaries must align with CRF tokens")
        first = starts[span.start]
        last = ends[span.end]
        indices = range(first, last + 1)
        if any(index in occupied for index in indices):
            raise ValueError("Spans must not overlap")
        label = span.label
        if span.subtype is not None:
            label = f"{label}/{span.subtype}"
        for offset, index in enumerate(indices):
            tags[index] = f"{'B' if offset == 0 else 'I'}-{label}"
            occupied.add(index)
    return tags


def _tags_to_spans(
    tags: Sequence[str], offsets: Sequence[tuple[int, int]]
) -> list[CharacterSpan]:
    if len(tags) != len(offsets):
        raise ValueError("CRF returned a tag count that does not match tokens")
    spans: list[CharacterSpan] = []
    active_label: str | None = None
    active_subtype: str | None = None
    active_start = 0
    active_end = 0

    def finish() -> None:
        if active_label is not None:
            spans.append(
                CharacterSpan(active_label, active_start, active_end, active_subtype)
            )

    for tag, (start, end) in zip(tags, offsets, strict=True):
        if tag == "O":
            finish()
            active_label = None
            active_subtype = None
            continue
        prefix, separator, entity = tag.partition("-")
        label, subtype_separator, subtype = entity.partition("/")
        if (
            separator != "-"
            or prefix not in {"B", "I"}
            or label not in SPAN_LABELS
        ):
            finish()
            active_label = None
            active_subtype = None
            continue
        subtype_value = subtype if subtype_separator else None
        if label == "EDIT_ACTION":
            if subtype_value not in EDIT_ACTION_VALUES:
                finish()
                active_label = None
                active_subtype = None
                continue
        elif subtype_separator:
            finish()
            active_label = None
            active_subtype = None
            continue
        if prefix == "B" or active_label != label or active_subtype != subtype_value:
            finish()
            active_label = label
            active_subtype = subtype_value
            active_start = start
            active_end = end
        else:
            active_end = end
    finish()
    return spans


def _repair_bio(tags: Sequence[str]) -> list[str]:
    """Repair illegal I-tags into B-tags so decoding always yields valid spans."""
    repaired: list[str] = []
    active: str | None = None
    for tag in tags:
        if tag == "O":
            active = None
            repaired.append(tag)
            continue
        prefix, separator, label = tag.partition("-")
        if not separator or prefix not in {"B", "I"}:
            repaired.append("O")
            active = None
            continue
        if prefix == "B" or active != label:
            repaired.append(f"B-{label}")
        else:
            repaired.append(tag)
        active = label
    return repaired
