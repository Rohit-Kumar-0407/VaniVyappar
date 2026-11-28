"""Model training (Phase 4).

Baseline: char n-gram linear classifier + CRF slot tagger.
Then fine-tune a small open-weights multilingual encoder (MuRIL / IndicBERT v2 /
distilled multilingual BERT / XLM-R; license must allow commercial use).
Export winner to ONNX int8 under ml/artifacts/<version>/ with a model card.
"""

from pathlib import Path

ARTIFACT_DIR = Path(__file__).resolve().parents[1] / "artifacts" / "v1"


def train() -> None:
    """Train the intent parser and export ONNX int8."""
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    raise NotImplementedError(
        "Training stub. Implement in Phase 4: baseline (char n-gram linear + CRF), "
        "fine-tuned multilingual encoder, ONNX int8 export (<=300 MB), model card, "
        "metrics: intent accuracy, per-slot span F1, per-language breakdown, "
        "calibration error, latency (p95 <= 400 ms for 30-word utterance on 2 vCPU)."
    )
