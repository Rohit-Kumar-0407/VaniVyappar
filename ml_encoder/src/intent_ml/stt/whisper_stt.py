"""Local STT behind the SpeechToText interface. No API, no key.
Env: WHISPER_MODEL (small|medium|large-v3, default small)."""
import math
import os
from dataclasses import dataclass

from faster_whisper import WhisperModel

# hi -> Hindi, en -> English. Hinglish has no code: we force Hindi and prime
# the decoder with Roman Hinglish text so it tends to emit Roman script.
_LANG = {"hi": "hi", "en": "en", "hinglish": "hi", "mixed": None}
_PROMPT = {
    "hinglish": "Rahul bhai ke order mein 10 packet aur add kar do. Kal subah 11 baje tak delivery.",
    "hi": "राहुल भाई के ऑर्डर में दस पैकेट और जोड़ दो।",
    "en": "Add 100 packets of cooking oil to my inventory.",
}

@dataclass
class Transcript:
    text_raw: str
    language: str
    confidence: float | None
    audio_seconds: float
    stt_provider: str


class WhisperSTT:
    def __init__(self, model: str | None = None) -> None:
        self.name = model or os.environ.get("WHISPER_MODEL", "small")
        self.model = WhisperModel(self.name, device="cpu", compute_type="int8")

    def transcribe(self, audio_path: str, language_hint: str = "mixed") -> Transcript:
        segs, info = self.model.transcribe(
            audio_path,
            language=_LANG.get(language_hint),
            initial_prompt=_PROMPT.get(language_hint),
            beam_size=5,
            vad_filter=True,
            condition_on_previous_text=False,
        )
        segs = list(segs)
        text = " ".join(s.text.strip() for s in segs).strip()
        conf = None
        if segs:
            conf = math.exp(sum(s.avg_logprob for s in segs) / len(segs))
        return Transcript(text, info.language, conf, info.duration, f"faster-whisper:{self.name}")