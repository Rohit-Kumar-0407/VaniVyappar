"""Speech-to-text interface and Wispr Flow implementation.

Wispr Flow is the ONLY STT provider. No mock, no external LLM API.
The app uploads audio to /v1/voice; the backend calls Wispr Flow with the
API key from env (never shipped in the app).
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class Transcript:
    text_raw: str
    text_formatted: str | None = None
    language: str = "en"
    confidence: float | None = None
    audio_seconds: float | None = None


class SpeechToText(ABC):
    """Interface so STT can be swapped later (one production impl shipped)."""

    @abstractmethod
    def transcribe(self, audio: bytes, language_hint: str) -> Transcript:
        """Transcribe audio bytes. language_hint: 'hi' or 'en' (Hinglish follows docs)."""
        raise NotImplementedError


class WisprFlowSTT(SpeechToText):
    """Wispr Flow Voice Interface API implementation (backend-mediated)."""

    def __init__(self, api_key: str, api_base: str, timeout_seconds: int = 60, max_retries: int = 3):
        self.api_key = api_key
        self.api_base = api_base.rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries

    def transcribe(self, audio: bytes, language_hint: str) -> Transcript:
        """Call Wispr Flow Voice Interface API.

        Exact endpoints/formats are read from https://api-docs.wisprflow.ai/ (llms.txt index).
        This stub raises NotImplementedError until the real client is wired in Phase 5.
        """
        raise NotImplementedError(
            "WisprFlowSTT.transcribe is not yet implemented. "
            "Wire the official Wispr Flow Voice Interface API in Phase 5. "
            "Do not use the unofficial wisprflow-sdk."
        )
