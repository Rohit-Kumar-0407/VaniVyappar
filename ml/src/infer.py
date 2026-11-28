"""Local inference over the trained ONNX artifact.

Used by offline evaluation. The backend has its own copy of this small runtime
(`app/nlp/parser.py`) so production depends on onnxruntime + numpy only.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort

from src.features import CharNGramFeatures, crf_features

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ARTIFACT = ROOT / "artifacts" / "v1"
TOKEN_RE = re.compile(r"\w+", re.UNICODE)
CONNECTOR_RE = re.compile(
    r"(?:\s+(?:aur|and|phir|then|also|sath hi|along with)\s+|,\s*)", re.IGNORECASE,
)


@dataclass
class Clause:
    text: str
    offset: int
    intent: str
    confidence: float
    spans: list[dict[str, Any]]


def split_clauses(text: str) -> list[Clause]:
    """Deterministically split an utterance into clauses at connectors."""
    clauses: list[Clause] = []
    cursor = 0
    for match in CONNECTOR_RE.finditer(text):
        if match.start() > cursor:
            clauses.append(Clause(text[cursor:match.start()], cursor, "", 0.0, []))
        cursor = match.end()
    if cursor < len(text) or not clauses:
        clauses.append(Clause(text[cursor:], cursor, "", 0.0, []))
    return [c for c in clauses if c.text.strip()]


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - logits.max(axis=1, keepdims=True)
    exp = np.exp(shifted)
    return exp / exp.sum(axis=1, keepdims=True)


def _probabilities(
    session: ort.InferenceSession, features: CharNGramFeatures, values: list[str],
) -> np.ndarray:
    if not values:
        return np.empty((0, 0), dtype=np.float32)
    logits = session.run(None, {"features": features.dense(values)})[0]
    return _softmax(np.asarray(logits, dtype=np.float32))


def _viterbi(
    emissions: np.ndarray, transitions: dict[str, float], labels: list[str],
    transition_scale: float = 0.15,
) -> list[int]:
    n = len(labels)
    trans = np.zeros((n + 2, n + 2), dtype=np.float64)
    for key, value in transitions.items():
        src, dst = key.split("->")
        si = n if src == "__START__" else labels.index(src) if src in labels else n + 1
        di = n if dst == "__END__" else labels.index(dst) if dst in labels else n + 1
        trans[si, di] = value * transition_scale
    scores = np.log(np.clip(emissions[0], 1e-9, 1.0)) + trans[n, :n]
    back: list[list[int]] = []
    for step in range(1, emissions.shape[0]):
        cand = scores[:, None] + trans[:n, :n]
        back.append(cand.argmax(axis=0).tolist())
        scores = cand.max(axis=0) + np.log(np.clip(emissions[step], 1e-9, 1.0))
    best = int(scores.argmax())
    path = [best]
    for choices in reversed(back):
        best = choices[best]
        path.append(best)
    return list(reversed(path))


def _crf_emissions(
    tokens: list[str], state_features: dict[str, dict[str, float]],
    labels: list[str],
) -> np.ndarray:
    """Emission logits from the exported CRF state-feature weights."""
    index = {label: i for i, label in enumerate(labels)}
    out = np.zeros((len(tokens), len(labels)), dtype=np.float64)
    for row, features in enumerate(crf_features(tokens)):
        for attr, value in features.items():
            weights = state_features.get(f"{attr}:{value}")
            if not weights:
                continue
            for label, weight in weights.items():
                col = index.get(label)
                if col is not None:
                    out[row, col] += weight
    return out


def _viterbi_logits(
    emissions: np.ndarray, transitions: dict[str, float], labels: list[str],
) -> list[int]:
    """Viterbi over unnormalized CRF scores (no softmax/log step)."""
    n = len(labels)
    trans = np.zeros((n + 2, n + 2), dtype=np.float64)
    for key, value in transitions.items():
        src, dst = key.split("->")
        si = n if src == "__START__" else labels.index(src) if src in labels else n + 1
        di = n if dst == "__END__" else labels.index(dst) if dst in labels else n + 1
        trans[si, di] = value
    scores = emissions[0].copy() + trans[n, :n]
    back: list[list[int]] = []
    for step in range(1, emissions.shape[0]):
        cand = scores[:, None] + trans[:n, :n]
        back.append(cand.argmax(axis=0).tolist())
        scores = cand.max(axis=0) + emissions[step]
    best = int(scores.argmax())
    path = [best]
    for choices in reversed(back):
        best = choices[best]
        path.append(best)
    return list(reversed(path))


def _spans_from_tags(
    matches: list[re.Match[str]], tags: list[int], labels: list[str], text: str,
) -> list[dict[str, Any]]:
    spans: list[dict[str, Any]] = []
    active_label = ""
    active_text = ""
    active_start = 0
    for match, idx in zip(matches, tags, strict=True):
        tag = labels[idx]
        label = tag.split("-", 1)[1] if "-" in tag else ""
        if not label:
            if active_label:
                spans.append({
                    "label": active_label, "text": active_text,
                    "start": active_start, "end": active_start + len(active_text),
                })
                active_label = ""
            continue
        if label == active_label:
            active_text = text[active_start:match.end()]
        else:
            if active_label:
                spans.append({
                    "label": active_label, "text": active_text,
                    "start": active_start, "end": active_start + len(active_text),
                })
            active_label = label
            active_start = match.start()
            active_text = match.group(0)
    if active_label:
        spans.append({
            "label": active_label, "text": active_text,
            "start": active_start, "end": active_start + len(active_text),
        })
    return spans


class ArtifactParser:
    """Runs the local artifact; no network, no tenant data, no guessing."""

    def __init__(
        self, artifact_dir: str | Path = DEFAULT_ARTIFACT,
        transition_scale: float = 0.15,
    ) -> None:
        self.dir = Path(artifact_dir)
        self.transition_scale = transition_scale
        meta_path = self.dir / "meta.json"
        if not meta_path.exists():
            raise FileNotFoundError(
                f"No trained artifact at {self.dir}. Run 'python -m src.train' first."
            )
        self.meta = json.loads(meta_path.read_text(encoding="utf-8"))
        labels = json.loads((self.dir / "labels.json").read_text(encoding="utf-8"))
        self.intent_labels: list[str] = labels["intents"]
        self.slot_labels: list[str] = labels["slots"]
        crf = json.loads((self.dir / "crf.json").read_text(encoding="utf-8"))
        self.transitions: dict[str, float] = crf["transitions"]
        self.state_features: dict[str, dict[str, float]] = crf.get("state_features", {})
        self.intent_features = CharNGramFeatures().load(self.dir / "intent_features")
        self.slot_features = CharNGramFeatures().load(self.dir / "slot_features")
        self.intent_session = ort.InferenceSession(str(self.dir / "model.int8.onnx"))
        self.slot_session = ort.InferenceSession(str(self.dir / "slots.int8.onnx"))

    def parse(self, text: str) -> list[Clause]:
        clauses = split_clauses(text)
        if not clauses:
            return []
        intent_probs = _probabilities(
            self.intent_session, self.intent_features, [c.text for c in clauses],
        )
        token_lists = [
            [m.group(0) for m in TOKEN_RE.finditer(c.text)] for c in clauses
        ]
        for clause, probs, tokens in zip(clauses, intent_probs, token_lists, strict=True):
            idx = int(probs.argmax())
            clause.intent = self.intent_labels[idx]
            clause.confidence = round(float(probs[idx]), 4)
            matches = list(TOKEN_RE.finditer(clause.text))
            if tokens:
                emissions = _crf_emissions(
                    tokens, self.state_features, self.slot_labels
                )
                tags = _viterbi_logits(
                    emissions, self.transitions, self.slot_labels
                )
                clause.spans = _spans_from_tags(
                    matches, tags, self.slot_labels, clause.text
                )
        return clauses


def calibration_error(confidences: list[float], correct: list[int], bins: int = 10) -> float:
    """Expected calibration error over equally sized confidence bins."""
    if not confidences:
        return 0.0
    pairs = sorted(zip(confidences, correct, strict=True))
    err = 0.0
    width = max(1, len(pairs) // bins)
    for i in range(0, len(pairs), width):
        chunk = pairs[i:i + width]
        if not chunk:
            continue
        conf = sum(c for c, _ in chunk) / len(chunk)
        acc = sum(a for _, a in chunk) / len(chunk)
        err += abs(conf - acc) * len(chunk) / len(pairs)
    return round(float(err), 4)
