"""Synthetic training-data generator (Phase 4).

Produces labeled utterances in Devanagari Hindi, Roman Hinglish, and English:
templates x paraphrases x gazetteers x number/unit/date expressions x
speech-style noise (fillers, dropped words, ASR-style misspellings, code-mixing,
elision) x compound multi-intent utterances.

Strict leakage control: split train/dev/test by template family. The golden test
set is hand-written and never used for training, threshold tuning, or selection.
"""

from pathlib import Path

OUTPUT_DIR = Path(__file__).resolve().parents[1] / "data" / "generated"


def generate() -> None:
    """Generate labeled synthetic data into ml/data/generated/."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    raise NotImplementedError(
        "Synthetic data generator stub. Implement in Phase 4 with: "
        "gazetteers (products/customers), templates, paraphrases, number/unit/date "
        "expressions, speech-style noise, compound multi-intent utterances, and "
        "train/dev/test split by template family."
    )
