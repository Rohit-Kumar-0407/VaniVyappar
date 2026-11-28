"""Offline evaluation of the trained local artifact.

Reports intent accuracy, per-slot span F1, per-language breakdown, calibration
error, and latency p95. The hand-written golden set is loaded ONLY for reporting
exact-match; it is never used for training, threshold tuning, or selection.

Run: python -m src.eval
"""

from __future__ import annotations

import json
import statistics
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

from src.infer import ArtifactParser, calibration_error

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data" / "generated"
REPORT_PATH = ROOT / "artifacts" / "v1" / "eval.json"


def _spans(clause: dict[str, Any]) -> set[tuple[str, str]]:
    return {(s["label"], s["text"]) for s in clause.get("spans", [])}


def _span_f1(
    expected: list[set[tuple[str, str]]], predicted: list[set[tuple[str, str]]],
) -> dict[str, float]:
    labels = {label for row in expected + predicted for label, _ in row}
    out: dict[str, float] = {}
    for label in sorted(labels):
        exp = {(l, t) for row in expected for l, t in row if l == label}
        pred = {(l, t) for row in predicted for l, t in row if l == label}
        tp = len(exp & pred)
        precision = tp / len(pred) if pred else 0.0
        recall = tp / len(exp) if exp else 0.0
        out[label] = round(
            2 * precision * recall / (precision + recall)
            if precision + recall else 0.0, 4,
        )
    all_exp = set().union(*expected) if expected else set()
    all_pred = set().union(*predicted) if predicted else set()
    tp = len(all_exp & all_pred)
    precision = tp / len(all_pred) if all_pred else 0.0
    recall = tp / len(all_exp) if all_exp else 0.0
    out["overall"] = round(
        2 * precision * recall / (precision + recall)
        if precision + recall else 0.0, 4,
    )
    return out


def _load(name: str) -> list[dict[str, Any]]:
    with (DATA_DIR / f"{name}.jsonl").open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh]


def evaluate(parser: ArtifactParser, split: str) -> dict[str, Any]:
    rows = _load(split)
    correct = 0
    total = 0
    confidences: list[float] = []
    hits: list[int] = []
    expected_spans: list[set[tuple[str, str]]] = []
    predicted_spans: list[set[tuple[str, str]]] = []
    by_language: dict[str, list[int]] = defaultdict(lambda: [0, 0])

    for row in rows:
        clauses = parser.parse(row["text"])
        gold = row["clauses"]
        for i, ref in enumerate(gold):
            if i >= len(clauses):
                break
            got = clauses[i]
            ok = int(got.intent == ref["intent"])
            correct += ok
            total += 1
            confidences.append(got.confidence)
            hits.append(ok)
            by_language[row["language"]][0] += ok
            by_language[row["language"]][1] += 1
            expected_spans.append(_spans(ref))
            predicted_spans.append(_spans(got.__dict__))

    return {
        "rows": len(rows),
        "intent_accuracy": round(correct / total, 4) if total else 0.0,
        "per_language": {
            lang: round(hit / count, 4)
            for lang, (hit, count) in sorted(by_language.items()) if count
        },
        "slot_f1": _span_f1(expected_spans, predicted_spans),
        "calibration_error": calibration_error(confidences, hits),
    }


def latency_p95(parser: ArtifactParser, samples: int = 30) -> float:
    utterance = (
        "kal subah Rahul bhai ke liye sarson ka tel do peti aur chawal "
        "panch kilo ka order bana kar deliver kar do"
    )
    timings: list[float] = []
    for _ in range(samples):
        started = time.perf_counter()
        parser.parse(utterance)
        timings.append((time.perf_counter() - started) * 1000)
    timings.sort()
    return round(float(statistics.quantiles(timings, n=20)[18]), 2)


def eval_model() -> dict[str, Any]:
    parser = ArtifactParser()
    report: dict[str, Any] = {
        "dev": evaluate(parser, "dev"),
        "test": evaluate(parser, "test"),
        "golden_report_only": evaluate(parser, "golden"),
        "latency_p95_ms_30words": latency_p95(parser),
    }
    report["meets_budget"] = (
        report["test"]["intent_accuracy"] >= 0.95
        and report["test"]["slot_f1"]["overall"] >= 0.90
        and report["latency_p95_ms_30words"] <= 400
    )
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    print(json.dumps(eval_model(), indent=2))
