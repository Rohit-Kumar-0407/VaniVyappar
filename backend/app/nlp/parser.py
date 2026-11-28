"""Intent parser interface and ONNX model implementation.

IntentParser.parse(text, language) -> ParseResult. The only implementation is
ModelIntentParser, which loads a locally-trained ONNX model from INTENT_MODEL_DIR
and fails fast with a helpful message if missing.

The model only tags spans (PRODUCT, CUSTOMER, QTY, UNIT, DATE_EXPR, TIME_EXPR,
ORDER_REF, EDIT_ACTION, STATUS_FILTER, LOW_FLAG) and classifies clause intents.
Numbers, units, dates, and entity IDs come only from deterministic normalizers
and resolvers. The model is tenant-agnostic.
"""

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Any
from uuid import uuid4

from app.schemas.parse import ParseResult


class IntentParser(ABC):
    """Interface so the parser can be swapped later (one production impl shipped)."""

    @abstractmethod
    def parse(self, text: str, language: str) -> ParseResult:
        """Parse a transcript into structured intents with field states."""
        raise NotImplementedError


class ModelIntentParser(IntentParser):
    """ONNX int8 intent parser running locally on CPU on the backend."""

    def __init__(self, model_dir: str | Path, model_file: str = "model.onnx"):
        self.model_dir = Path(model_dir)
        self.model_file = model_file
        self._session = None
        self._model_version = "v0-stub"

    def _load(self) -> Any:
        if self._session is not None:
            return self._session
        model_path = self.model_dir / self.model_file
        if not model_path.exists():
            raise FileNotFoundError(
                f"Intent model artifact not found at {model_path}. "
                "Run 'make train' to build it, or set INTENT_MODEL_DIR to a valid directory. "
                "The parser cannot run without a trained model (no fallback)."
            )
        try:
            import onnxruntime as ort  # type: ignore[import-not-found]  # noqa: PLC0415
        except ImportError as exc:
            raise ImportError(
                "onnxruntime is required to run the intent model. "
                "Install backend requirements (onnxruntime)."
            ) from exc
        self._session = ort.InferenceSession(str(model_path))
        self._model_version = "v1-onnx"
        return self._session

    def parse(self, text: str, language: str) -> ParseResult:
        """Parse text into a ParseResult.

        Stub: returns empty intents until the trained ONNX model is available
        and wired in Phase 4. The real implementation runs the ONNX session,
        tags spans, classifies clause intents, then deterministic normalizers
        resolve numbers/units/dates/entities and assign field states.
        """
        self._load()
        return ParseResult(
            transcript_id=uuid4(),
            language=language,
            intents=[],
        )
