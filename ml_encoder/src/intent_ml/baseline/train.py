"""Fit the C3 baseline on train and report metrics on dev only."""

from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from intent_ml.baseline.intent import CharTfidfIntentClassifier
from intent_ml.baseline.segmenter import RuleClauseSegmenter
from intent_ml.baseline.spans import CrfSpanTagger
from intent_ml.bio import CharacterSpan
from intent_ml.labels import INTENTS, SPAN_LABELS

DEFAULT_SEED = 1729
DEFAULT_ROOT = Path("data")
DEFAULT_OUTPUT = Path("artifacts/baseline")


@dataclass(frozen=True)
class ClauseExample:
    record_id: str
    language: str
    text: str
    start: int
    end: int
    intent: str
    spans: tuple[CharacterSpan, ...]


def _read_records(path: Path) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    with path.open(encoding="utf-8") as source:
        for line_number, raw in enumerate(source, start=1):
            if not raw.strip():
                continue
            row = json.loads(raw)
            if not isinstance(row, dict):
                raise ValueError(f"{path}:{line_number}: expected a JSON object")
            records.append(row)
    if not records:
        raise ValueError(f"{path}: no records available")
    return records


def _clauses(records: list[dict[str, Any]]) -> list[ClauseExample]:
    result: list[ClauseExample] = []
    for row in records:
        text = row["text"]
        record_id = row["id"]
        language = row["language"]
        if not isinstance(text, str) or not isinstance(record_id, str):
            raise ValueError("processed records must include string id and text")
        if not isinstance(language, str):
            raise ValueError(f"{record_id}: language must be a string")
        for clause in row["clauses"]:
            start = clause["start"]
            end = clause["end"]
            if not isinstance(start, int) or not isinstance(end, int):
                raise ValueError(f"{record_id}: invalid clause offsets")
            clause_text = text[start:end]
            spans = tuple(
                CharacterSpan(
                    label=span["label"],
                    start=span["start"] - start,
                    end=span["end"] - start,
                    subtype=span.get("subtype"),
                )
                for span in clause["spans"]
            )
            result.append(
                ClauseExample(
                    record_id=record_id,
                    language=language,
                    text=clause_text,
                    start=start,
                    end=end,
                    intent=clause["intent"],
                    spans=spans,
                )
            )
    return result


def _training_command_starters(
    examples: list[ClauseExample],
) -> dict[str, list[str]]:
    starters: dict[str, set[str]] = {}
    for example in examples:
        words = re.findall(r"\w+", example.text.casefold())
        if words:
            starters.setdefault(example.language, set()).add(" ".join(words[:2]))
    return {
        language: sorted(values) for language, values in starters.items()
    }


def _classification_metrics(
    gold: list[str], predicted: list[str], languages: list[str]
) -> dict[str, Any]:
    if (
        len(gold) != len(predicted)
        or len(gold) != len(languages)
        or not gold
    ):
        raise ValueError(
            "classification metrics need equally sized non-empty labels and languages"
        )
    per_class: dict[str, dict[str, float | int]] = {}
    f1_values: list[float] = []
    confusions: Counter[tuple[str, str]] = Counter()
    language_counts: dict[str, list[int]] = {}
    for actual, guess, language in zip(gold, predicted, languages, strict=True):
        language_counts.setdefault(language, [0, 0])
        language_counts[language][1] += 1
        if actual == guess:
            language_counts[language][0] += 1
        else:
            confusions[(actual, guess)] += 1
    for label in INTENTS:
        true_positive = sum(
            actual == label and guess == label
            for actual, guess in zip(gold, predicted, strict=True)
        )
        false_positive = sum(
            actual != label and guess == label
            for actual, guess in zip(gold, predicted, strict=True)
        )
        false_negative = sum(
            actual == label and guess != label
            for actual, guess in zip(gold, predicted, strict=True)
        )
        precision = (
            true_positive / (true_positive + false_positive)
            if true_positive + false_positive
            else 0.0
        )
        recall = (
            true_positive / (true_positive + false_negative)
            if true_positive + false_negative
            else 0.0
        )
        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall
            else 0.0
        )
        per_class[label] = {
            "support": sum(actual == label for actual in gold),
            "precision": precision,
            "recall": recall,
            "f1": f1,
        }
        f1_values.append(f1)
    supported_f1 = [
        float(values["f1"])
        for values in per_class.values()
        if values["support"] > 0
    ]
    return {
        "support": len(gold),
        "accuracy": sum(a == b for a, b in zip(gold, predicted, strict=True))
        / len(gold),
        "macro_f1_all_schema_intents": sum(f1_values) / len(f1_values),
        "macro_f1_supported_intents": sum(supported_f1) / len(supported_f1),
        "per_intent": per_class,
        "top_confusions": [
            {"gold": actual, "predicted": guess, "count": count}
            for (actual, guess), count in sorted(
                confusions.items(),
                key=lambda item: (-item[1], item[0][0], item[0][1]),
            )[:10]
        ],
        "per_language_accuracy": {
            language: {
                "correct": correct,
                "support": support,
                "accuracy": correct / support,
            }
            for language, (correct, support) in sorted(language_counts.items())
        },
    }


def _prf(
    gold: set[tuple[Any, ...]], predicted: set[tuple[Any, ...]]
) -> dict[str, float | int]:
    correct = len(gold & predicted)
    precision = correct / len(predicted) if predicted else 0.0
    recall = correct / len(gold) if gold else 0.0
    f1 = (
        2 * precision * recall / (precision + recall)
        if precision + recall
        else 0.0
    )
    return {
        "gold": len(gold),
        "predicted": len(predicted),
        "matched": correct,
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }


def _span_metrics(
    gold: set[tuple[int, int, int, str, str | None]],
    predicted: set[tuple[int, int, int, str, str | None]],
) -> dict[str, Any]:
    by_label = {
        label: _prf(
            {item for item in gold if item[3] == label},
            {item for item in predicted if item[3] == label},
        )
        for label in SPAN_LABELS
    }
    supported_f1 = [
        float(value["f1"])
        for value in by_label.values()
        if value["gold"] > 0
    ]
    return {
        "exact_micro": _prf(gold, predicted),
        "macro_f1_all_schema_labels": sum(
            float(value["f1"]) for value in by_label.values()
        )
        / len(SPAN_LABELS),
        "macro_f1_supported_labels": sum(supported_f1) / len(supported_f1),
        "per_label": by_label,
    }


def evaluate_dev(
    examples: list[ClauseExample],
    records: list[dict[str, Any]],
    intent_model: CharTfidfIntentClassifier,
    span_model: CrfSpanTagger,
    segmenter: RuleClauseSegmenter,
) -> dict[str, Any]:
    """Evaluate classifier, CRF, and segmentation only on the supplied dev set."""
    gold_intents = [example.intent for example in examples]
    predicted_intents = [intent_model.predict(example.text) for example in examples]
    gold_spans: set[tuple[int, int, int, str, str | None]] = set()
    isolated_spans: set[tuple[int, int, int, str, str | None]] = set()
    for index, example in enumerate(examples):
        gold_spans.update(
            (
                index,
                span.start + example.start,
                span.end + example.start,
                span.label,
                span.subtype,
            )
            for span in example.spans
        )
        isolated_spans.update(
            (
                index,
                span.start + example.start,
                span.end + example.start,
                span.label,
                span.subtype,
            )
            for span in span_model.predict(example.text)
        )

    gold_boundaries: set[tuple[int, int]] = set()
    predicted_boundaries: set[tuple[int, int]] = set()
    gold_pipeline_spans: set[tuple[int, int, int, str, str | None]] = set()
    exact_segmentations = 0
    total_records = 0
    for record_index, record in enumerate(records):
        record_text = record["text"]
        language = record["language"]
        clauses = record["clauses"]
        expected = [(clause["start"], clause["end"]) for clause in clauses]
        predicted_segments = segmenter.segment(record_text, language)
        expected_ends = {end for _, end in expected[:-1]}
        predicted_ends = {segment.end for segment in predicted_segments[:-1]}
        gold_boundaries.update((record_index, end) for end in expected_ends)
        predicted_boundaries.update((record_index, end) for end in predicted_ends)
        exact_segmentations += expected == [
            (segment.start, segment.end) for segment in predicted_segments
        ]
        total_records += 1
        for segment in predicted_segments:
            segment_text = record_text[segment.start:segment.end]
            for span in span_model.predict(segment_text):
                gold_pipeline_spans.add(
                    (
                        record_index,
                        span.start + segment.start,
                        span.end + segment.start,
                        span.label,
                        span.subtype,
                    )
                )

    return {
        "evaluation_split": "dev",
        "intent_on_gold_clause_boundaries": _classification_metrics(
            gold_intents,
            predicted_intents,
            [example.language for example in examples],
        ),
        "span_on_gold_clause_boundaries": _span_metrics(gold_spans, isolated_spans),
        "span_end_to_end_with_segmenter": _span_metrics(
            _all_record_spans(records), gold_pipeline_spans
        ),
        "clause_segmentation": {
            **_prf(gold_boundaries, predicted_boundaries),
            "exact_record_accuracy": exact_segmentations / total_records,
            "records": total_records,
        },
    }


def _all_record_spans(
    records: list[dict[str, Any]],
) -> set[tuple[int, int, int, str, str | None]]:
    spans: set[tuple[int, int, int, str, str | None]] = set()
    for record_index, record in enumerate(records):
        for clause in record["clauses"]:
            spans.update(
                (
                    record_index,
                    span["start"],
                    span["end"],
                    span["label"],
                    span.get("subtype"),
                )
                for span in clause["spans"]
            )
    return spans


def train_and_evaluate(
    root: Path = DEFAULT_ROOT,
    output: Path = DEFAULT_OUTPUT,
    *,
    seed: int = DEFAULT_SEED,
) -> dict[str, Any]:
    """Fit on train only, then read the dev split once for final metrics."""
    train_records = _read_records(root / "processed" / "train.jsonl")
    train_examples = _clauses(train_records)
    intent_model = CharTfidfIntentClassifier(random_state=seed)
    intent_model.fit([(item.text, item.intent) for item in train_examples])
    output.mkdir(parents=True, exist_ok=True)
    intent_model.save(output / "intent-char-tfidf.joblib")

    span_model = CrfSpanTagger()
    span_model.fit(
        [(item.text, item.spans) for item in train_examples],
        output / "span-crf.crfsuite",
        max_iterations=100,
        c1=0.1,
        c2=0.1,
    )
    segmenter = RuleClauseSegmenter.from_jsonl(
        root / "banks" / "connectors.jsonl",
        _training_command_starters(train_examples),
    )

    dev_records = _read_records(root / "processed" / "dev.jsonl")
    dev_examples = _clauses(dev_records)
    metrics = evaluate_dev(
        dev_examples, dev_records, intent_model, span_model, segmenter
    )
    report = {
        "schema_version": 1,
        "seed": seed,
        "training_split": "train",
        "evaluation_split": "dev",
        "test_split_opened": False,
        "golden_split_opened": False,
        "train_records": len(train_records),
        "train_clauses": len(train_examples),
        "dev_records": len(dev_records),
        "dev_clauses": len(dev_examples),
        "intent_model": {
            "type": "logistic-regression",
            "features": "character TF-IDF",
            "analyzer": "char",
            "ngram_range": [1, 5],
            "lowercase": True,
            "sublinear_tf": True,
            "regularization_C": 1.0,
            "max_iterations": 1000,
            "random_state": seed,
        },
        "span_model": {
            "type": "linear-chain-crf",
            "implementation": "python-crfsuite",
            "max_iterations": 100,
            "c1": 0.1,
            "c2": 0.1,
        },
        "segmenter": {
            "type": "rule-based",
            "rules": [
                "sequential connectors followed by train-derived clause starters",
                "sentence punctuation before train-derived clause starters",
            ],
        },
        "metrics": metrics,
        "artifacts": [
            "intent-char-tfidf.joblib",
            "span-crf.crfsuite",
            "dev-metrics.json",
        ],
    }
    (output / "dev-metrics.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    args = parser.parse_args()
    try:
        report = train_and_evaluate(args.root, args.output, seed=args.seed)
    except (OSError, ValueError, RuntimeError) as error:
        parser.exit(1, f"baseline training failed: {error}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
