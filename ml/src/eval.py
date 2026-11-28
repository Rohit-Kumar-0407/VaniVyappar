"""Model evaluation (Phase 4).

Report intent accuracy, per-slot span F1, per-language breakdown, calibration
error, and latency. Held-out synthetic test: intent accuracy >= 95%, slot F1 >= 90%.
Golden exact-match >= 85% (never used for training/tuning/selection).
"""

from pathlib import Path

ARTIFACT_DIR = Path(__file__).resolve().parents[1] / "artifacts" / "v1"


def eval_model() -> None:
    """Evaluate the trained model."""
    raise NotImplementedError(
        "Evaluation stub. Implement in Phase 4 with offline eval on held-out "
        "synthetic test + hand-written golden set (never tuned on)."
    )
