"""Data-generation invariants: label integrity, splits, and leakage control."""

from __future__ import annotations

import json

import pytest

from data import generator
from data import golden as golden_data
from data import seed as seed_data

GENERATED = generator.OUTPUT_DIR


@pytest.fixture(scope="module", autouse=True)
def generated_data() -> None:
    generator.generate()


def _load(name: str) -> list[dict]:
    with (GENERATED / f"{name}.jsonl").open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh]


def test_counts_meet_brief() -> None:
    assert len(seed_data.SEED_UTTERANCES) >= 150
    assert len(golden_data.GOLDEN_UTTERANCES) >= 60
    for split in ("train", "dev", "test"):
        assert len(_load(split)) > 100


def test_labels_match_text_offsets() -> None:
    for name in ("train", "dev", "test", "golden"):
        for row in _load(name):
            text = row["text"]
            for clause in row["clauses"]:
                offset = clause["offset"]
                assert text[offset:offset + len(clause["text"])] == clause["text"]
                assert clause["intent"]
                for span in clause["spans"]:
                    start = offset + span["start"]
                    end = offset + span["end"]
                    assert text[start:end] == span["text"]
                    assert span["label"] in {
                        "PRODUCT", "CUSTOMER", "QTY", "UNIT", "DATE_EXPR",
                        "TIME_EXPR", "ORDER_REF", "EDIT_ACTION", "STATUS_FILTER",
                        "LOW_FLAG",
                    }


def test_splits_have_no_exact_text_leakage() -> None:
    texts = {split: {row["text"] for row in _load(split)}
             for split in ("train", "dev", "test")}
    assert not (texts["train"] & texts["dev"])
    assert not (texts["train"] & texts["test"])
    assert not (texts["dev"] & texts["test"])
    # Every template family contributes to all splits, so dev/test measure
    # generalization to new values rather than unseen phrasings.
    families = {split: {row["family"] for row in _load(split) if "family" in row}
                for split in ("train", "dev", "test")}
    assert families["train"] & families["dev"]
    assert families["train"] & families["test"]


def test_golden_never_leaks_into_training() -> None:
    golden_texts = {row["text"] for row in _load("golden")}
    training_texts: set[str] = set()
    for split in ("train", "dev", "test"):
        training_texts |= {row["text"] for row in _load(split)}
    assert not (golden_texts & training_texts)

    seed_texts = {row["text"] for row in _load("handwritten_seed")}
    assert not (seed_texts & {row["text"] for row in _load("dev")})
    assert not (seed_texts & {row["text"] for row in _load("test")})
