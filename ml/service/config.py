"""Runtime configuration for the standalone ML parse service.

Paths are resolved relative to the ``ml/`` project root, so the service works
from any current working directory. Environment variables are read on every
call so tests can point the app at a different artifact without reimporting.
"""

from __future__ import annotations

import os
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL_DIR = "artifacts/v1"
DEFAULT_PORT = 8001


def get_model_dir() -> Path:
    """Return the configured artifact directory as an absolute path."""
    configured = os.environ.get("ML_MODEL_DIR", DEFAULT_MODEL_DIR).strip()
    path = Path(configured).expanduser()
    if not path.is_absolute():
        path = ML_ROOT / path
    return path.resolve()


def get_port() -> int:
    """Return the configured listen port, failing loudly on bad input."""
    configured = os.environ.get("ML_PORT", str(DEFAULT_PORT)).strip()
    try:
        return int(configured)
    except ValueError as exc:
        raise ValueError(f"ML_PORT must be an integer, got {configured!r}") from exc
