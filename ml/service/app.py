"""FastAPI application for parse-only inference.

Run from ``ml/``::

    uvicorn service.app:app --host 0.0.0.0 --port 8001

The artifact is loaded lazily, once per directory, from the local filesystem.
No network calls, external LLM, mock parser, or fallback are used: a missing or
unreadable artifact returns 503 instead of a fabricated parse.
"""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request

from service.config import get_model_dir
from service.fields import fields_for, issues_for
from service.schemas import (
    HealthResponse,
    IntentOut,
    ModelInfoResponse,
    ParseRequest,
    ParseResponse,
)
from src.infer import ArtifactParser

app = FastAPI(title="VaniVyappar ML parse service", version="v1")
app.state.parser = None
app.state.parser_lock = threading.Lock()

_ARTIFACT_FILES = (
    "meta.json",
    "labels.json",
    "crf.json",
    "model.int8.onnx",
    "slots.int8.onnx",
    "intent_features/vocab.json",
    "intent_features/idf.npy",
    "slot_features/vocab.json",
    "slot_features/idf.npy",
)


def _artifact_error(directory: Path, reason: str) -> HTTPException:
    return HTTPException(
        status_code=503,
        detail=(
            f"ML artifact unavailable at {directory}: {reason}. "
            "Run 'python -m src.train' in ml/ or set ML_MODEL_DIR to a trained "
            "artifact. No fallback parser exists."
        ),
    )


def _read_json(path: Path) -> dict[str, Any]:
    try:
        data: Any = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise _artifact_error(path.parent, f"cannot read {path.name} ({exc})") from exc
    if not isinstance(data, dict):
        raise _artifact_error(path.parent, f"{path.name} is not a JSON object")
    return data


def _load_parser(directory: Path) -> ArtifactParser:
    missing = [name for name in _ARTIFACT_FILES if not (directory / name).is_file()]
    if missing:
        raise _artifact_error(directory, f"missing {', '.join(missing)}")
    try:
        return ArtifactParser(directory)
    except (FileNotFoundError, OSError, KeyError, ValueError, RuntimeError) as exc:
        raise _artifact_error(directory, f"load failed ({exc})") from exc


def get_parser(request: Request) -> ArtifactParser:
    """Return the cached artifact parser, reloading when ML_MODEL_DIR changes."""
    directory = get_model_dir()
    cached: ArtifactParser | None = getattr(request.app.state, "parser", None)
    if cached is not None and cached.dir == directory:
        return cached
    lock: threading.Lock = request.app.state.parser_lock
    with lock:
        cached = getattr(request.app.state, "parser", None)
        if cached is not None and cached.dir == directory:
            return cached
        parser = _load_parser(directory)
        request.app.state.parser = parser
        return parser


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Report liveness and the version actually present in the artifact."""
    directory = get_model_dir()
    meta = _read_json(directory / "meta.json")
    version = meta.get("version")
    if not isinstance(version, str) or not version:
        raise _artifact_error(directory, "meta.json has no model version")
    return HealthResponse(status="ok", model_version=version)


@app.get("/model/info", response_model=ModelInfoResponse)
def model_info() -> ModelInfoResponse:
    """Report the artifact's approach and held-out test metrics."""
    directory = get_model_dir()
    meta = _read_json(directory / "meta.json")
    report = _read_json(directory / "eval.json")
    test = report.get("test")
    if not isinstance(test, dict):
        raise _artifact_error(directory, "eval.json has no test report")
    slots = test.get("slot_f1")
    if not isinstance(slots, dict):
        raise _artifact_error(directory, "eval.json has no slot_f1 report")
    version, approach = meta.get("version"), meta.get("approach")
    if not isinstance(version, str) or not isinstance(approach, str):
        raise _artifact_error(directory, "meta.json has no version or approach")
    try:
        return ModelInfoResponse(
            version=version,
            approach=approach,
            intent_accuracy_test=float(test["intent_accuracy"]),
            slot_f1_test=float(slots["overall"]),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise _artifact_error(directory, f"invalid metrics in eval.json ({exc})") from exc


@app.post("/parse", response_model=ParseResponse)
def parse(payload: ParseRequest, request: Request) -> ParseResponse:
    """Split, classify and tag raw spans; all resolution stays in the backend."""
    parser = get_parser(request)
    intents: list[IntentOut] = []
    for clause in parser.parse(payload.text):
        fields = fields_for(clause.intent, clause.spans, clause.confidence)
        intents.append(
            IntentOut(
                type=clause.intent,
                issues=issues_for(clause.intent, fields),
                fields=fields,
            )
        )
    return ParseResponse(language=payload.language, intents=intents)
