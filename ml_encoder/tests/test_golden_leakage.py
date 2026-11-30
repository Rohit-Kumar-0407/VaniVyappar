import json
from pathlib import Path

from intent_ml.eval.leakage import find_golden_leakage


def test_separate_leakage_check_finds_normalized_golden_match(tmp_path: Path) -> None:
    golden = tmp_path / "golden.jsonl"
    golden.write_text(
        json.dumps(
            {
                "id": "g-1",
                "lang": "en",
                "clauses": [{"intent": "other", "marked": "Hello, [[PRODUCT:rice]]!"}],
            }
        )
        + "\n",
        encoding="utf-8",
    )
    processed = tmp_path / "train.jsonl"
    processed.write_text(
        json.dumps({"id": "train-1", "text": "hello rice"}) + "\n",
        encoding="utf-8",
    )

    assert find_golden_leakage(golden, [processed]) == [
        {"golden_id": "g-1", "processed_id": "train-1", "split": "train"}
    ]
