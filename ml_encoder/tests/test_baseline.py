import json
from pathlib import Path

import pytest

from intent_ml.baseline.features import sequence_features
from intent_ml.baseline.intent import CharTfidfIntentClassifier
from intent_ml.baseline.segmenter import RuleClauseSegmenter
from intent_ml.baseline.train import _classification_metrics
from intent_ml.bio import CharacterSpan


def test_char_tfidf_linear_classifier_uses_one_to_five_grams_and_persists(
    tmp_path: Path,
) -> None:
    examples = [
        ("add rice stock", "add_stock"),
        ("rice stock add", "add_stock"),
        ("show rice stock", "check_stock"),
        ("check stock rice", "check_stock"),
    ]
    first = CharTfidfIntentClassifier()
    second = CharTfidfIntentClassifier()
    first.fit(examples)
    second.fit(examples)

    assert first.vectorizer.analyzer == "char"
    assert first.vectorizer.ngram_range == (1, 5)
    assert first.classifier.__class__.__name__ == "LogisticRegression"
    assert first.classifier.get_params()["C"] == 1.0
    vocabulary = first.vectorizer.get_feature_names_out()
    assert any(len(feature) == 1 for feature in vocabulary)
    assert any(len(feature) == 5 for feature in vocabulary)
    assert first.predict("add rice stock") == "add_stock"
    assert [first.predict(text) for text, _ in examples] == [
        second.predict(text) for text, _ in examples
    ]
    path = tmp_path / "intent.joblib"
    first.save(path)
    assert CharTfidfIntentClassifier.load(path).predict("show rice stock") == (
        "check_stock"
    )


def test_crf_features_follow_whitespace_tokenization() -> None:
    features = sequence_features("  paanch  kg rice ")
    assert len(features) == 3
    assert features[0]["BOS"] == 1.0
    assert features[-1]["EOS"] == 1.0
    assert any("has_devanagari" in item for item in sequence_features("१००"))


def test_classification_report_includes_top_confusions_and_language_accuracy() -> None:
    report = _classification_metrics(
        ["add_stock", "add_stock", "check_stock", "other", "other"],
        ["add_stock", "check_stock", "add_stock", "other", "check_stock"],
        ["en", "en", "hi", "hi", "hinglish"],
    )

    assert report["top_confusions"] == [
        {"gold": "add_stock", "predicted": "check_stock", "count": 1},
        {"gold": "check_stock", "predicted": "add_stock", "count": 1},
        {"gold": "other", "predicted": "check_stock", "count": 1},
    ]
    assert report["per_language_accuracy"] == {
        "en": {"correct": 1, "support": 2, "accuracy": 0.5},
        "hi": {"correct": 1, "support": 2, "accuracy": 0.5},
        "hinglish": {"correct": 0, "support": 1, "accuracy": 0.0},
    }


def test_rule_segmenter_splits_connectors_and_punctuation() -> None:
    segmenter = RuleClauseSegmenter(
        {"en": [" and ", " then "], "hi": [" और "]},
        {"en": ["add", "show", "list"]},
    )
    text = "  Add rice and show stock. List orders  "
    segments = segmenter.segment(text, "en")

    assert [text[item.start:item.end] for item in segments] == [
        "Add rice and show stock.",
        "List orders",
    ]
    single = "Add salt and rice now"
    assert segmenter.segment(single, "en") == [
        type(segments[0])(0, len(single))
    ]
    compound = "Add rice, then show stock"
    split = segmenter.segment(compound, "en")
    assert [compound[item.start:item.end] for item in split] == [
        "Add rice,",
        "show stock",
    ]
    punctuation_compound = "Add rice. Show stock"
    punctuation_split = segmenter.segment(punctuation_compound, "en")
    assert [
        punctuation_compound[item.start:item.end] for item in punctuation_split
    ] == ["Add rice.", "Show stock"]


def test_crf_span_tagger_trains_and_preserves_offsets(tmp_path: Path) -> None:
    pytest.importorskip("pycrfsuite")
    from intent_ml.baseline.spans import CrfSpanTagger

    text = "Add 100 kg rice"
    spans = [CharacterSpan("QTY", 4, 7), CharacterSpan("UNIT", 8, 10)]
    tagger = CrfSpanTagger()
    path = tmp_path / "span.crfsuite"
    tagger.fit(
        [
            (text, spans),
            (
                "Add 200 kg flour",
                [CharacterSpan("QTY", 4, 7), CharacterSpan("UNIT", 8, 10)],
            ),
            ("show rice stock", []),
            ("show flour stock", []),
        ],
        path,
        max_iterations=20,
    )

    assert path.is_file()
    predicted = tagger.predict(text)
    assert all(0 <= span.start < span.end <= len(text) for span in predicted)
    assert any(
        span.label == "QTY" and text[span.start:span.end] == "100"
        for span in predicted
    )


def test_training_entrypoint_reads_only_train_and_dev(tmp_path: Path) -> None:
    pytest.importorskip("pycrfsuite")
    from intent_ml.baseline.train import train_and_evaluate

    root = tmp_path / "input"
    processed = root / "processed"
    processed.mkdir(parents=True)

    def row(record_id: str, text: str, intent: str, with_spans: bool) -> dict:
        spans = (
            [
                {"label": "QTY", "start": 4, "end": 6, "text": "10"},
                {"label": "UNIT", "start": 7, "end": 9, "text": "kg"},
                {"label": "PRODUCT", "start": 10, "end": 14, "text": "rice"},
            ]
            if with_spans
            else []
        )
        return {
            "id": record_id,
            "text": text,
            "language": "en",
            "clauses": [
                {"intent": intent, "start": 0, "end": len(text), "spans": spans}
            ],
        }

    train_rows = [
        row("train-1", "Add 10 kg rice", "add_stock", True),
        row("train-2", "Add 20 kg rice", "add_stock", True),
        row("train-3", "hello there", "other", False),
        row("train-4", "good morning", "other", False),
    ]
    dev_rows = [
        row("dev-1", "Add 10 kg rice", "add_stock", True),
        row("dev-2", "hello there", "other", False),
    ]
    for split, rows in (("train", train_rows), ("dev", dev_rows)):
        (processed / f"{split}.jsonl").write_text(
            "".join(json.dumps(item) + "\n" for item in rows), encoding="utf-8"
        )
    banks = root / "banks"
    banks.mkdir()
    (banks / "connectors.jsonl").write_text(
        '{"text":" and ","lang":"en"}\n', encoding="utf-8"
    )

    report = train_and_evaluate(root, tmp_path / "artifacts")

    assert report["evaluation_split"] == "dev"
    assert report["test_split_opened"] is False
    assert report["golden_split_opened"] is False
    assert report["dev_records"] == 2
