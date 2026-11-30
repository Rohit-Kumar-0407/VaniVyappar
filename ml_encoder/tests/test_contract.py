import pytest
from pydantic import ValidationError

from intent_ml.contract import RawClause, RawParse, RawSpan, RawTagger


def _valid_parse() -> RawParse:
    text = "Add 12 kg rice"
    span = RawSpan(
        label="QTY",
        text="12",
        start=4,
        end=6,
        confidence=0.9,
    )
    clause = RawClause(
        intent="add_stock",
        intent_confidence=0.8,
        start=0,
        end=len(text),
        spans=[span],
    )
    return RawParse(
        text=text,
        language="en",
        clauses=[clause],
        model_version="test-v1",
    )


def test_raw_parse_contract_preserves_text_and_offsets() -> None:
    parsed = _valid_parse()

    assert parsed.text == "Add 12 kg rice"
    assert parsed.text[parsed.clauses[0].spans[0].start : 6] == "12"
    assert parsed.model_dump()["clauses"][0]["spans"][0]["label"] == "QTY"


def test_edit_action_span_requires_allowed_subtype() -> None:
    span = RawSpan(
        label="EDIT_ACTION",
        text="cancel kar do",
        start=0,
        end=13,
        confidence=0.9,
        subtype="cancel",
    )

    assert span.subtype == "cancel"
    with pytest.raises(ValidationError, match="require a valid subtype"):
        RawSpan(
            label="EDIT_ACTION",
            text="cancel kar do",
            start=0,
            end=13,
            confidence=0.9,
            subtype="undo",
        )
    with pytest.raises(ValidationError, match="Only EDIT_ACTION"):
        RawSpan(
            label="PRODUCT",
            text="rice",
            start=0,
            end=4,
            confidence=0.9,
            subtype="cancel",
        )


def test_raw_tagger_protocol_accepts_structural_implementation() -> None:
    class ExampleTagger:
        def tag(self, text: str, language: str) -> RawParse:
            del text, language
            return _valid_parse()

    tagger: RawTagger = ExampleTagger()

    assert tagger.tag("ignored", "en").model_version == "test-v1"


@pytest.mark.parametrize(
    ("kwargs", "message"),
    [
        (
            {"label": "ITEM", "text": "rice", "start": 0, "end": 4, "confidence": 1.1},
            "less than or equal to 1",
        ),
        (
            {"label": "PRODUCT", "text": "rice", "start": 1, "end": 4, "confidence": 1},
            "length must match",
        ),
        (
            {"label": "ITEM", "text": "rice", "start": 0, "end": 4, "confidence": 1},
            "Unknown span label",
        ),
    ],
)
def test_raw_span_rejects_invalid_contract_data(
    kwargs: dict[str, object], message: str
) -> None:
    with pytest.raises(ValidationError, match=message):
        RawSpan.model_validate(kwargs)


def test_raw_parse_rejects_text_or_offset_mismatch() -> None:
    parse = _valid_parse().model_dump()
    parse["text"] = "Add 13 kg rice"

    with pytest.raises(ValidationError, match="exactly match"):
        RawParse.model_validate(parse)


def test_raw_parse_rejects_unsupported_language_and_extra_fields() -> None:
    parse = _valid_parse().model_dump()
    parse["language"] = "ta"
    with pytest.raises(ValidationError, match="Unsupported language"):
        RawParse.model_validate(parse)

    parse = _valid_parse().model_dump()
    parse["tenant_id"] = "not-allowed"
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        RawParse.model_validate(parse)


def test_raw_parse_accepts_mixed_language_hint() -> None:
    parse = _valid_parse().model_dump()
    parse["language"] = "mixed"

    assert RawParse.model_validate(parse).language == "mixed"
