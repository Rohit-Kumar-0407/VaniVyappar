import pytest

from intent_ml.schema import CharacterSpan, bio_to_spans, spans_to_bio


def test_bio_round_trip_preserves_character_offsets_and_whitespace() -> None:
    text = "  add  12 kg rice  "
    spans = [
        CharacterSpan("QTY", 7, 9),
        CharacterSpan("UNIT", 10, 12),
        CharacterSpan("PRODUCT", 13, 17),
    ]

    tags = spans_to_bio(text, spans)

    assert bio_to_spans(text, tags) == spans
    assert text[spans[0].start : spans[0].end] == "12"
    assert tags == ["O", "B-QTY", "B-UNIT", "B-PRODUCT"]


def test_edit_action_subtype_survives_bio_round_trip() -> None:
    span = CharacterSpan("EDIT_ACTION", 0, 13, "cancel")

    tags = spans_to_bio("cancel kar do", [span])

    assert tags == [
        "B-EDIT_ACTION/cancel",
        "I-EDIT_ACTION/cancel",
        "I-EDIT_ACTION/cancel",
    ]
    assert bio_to_spans("cancel kar do", tags) == [span]


@pytest.mark.parametrize(
    ("text", "span", "message"),
    [
        ("rice", CharacterSpan("PRODUCT", 1, 4), "boundaries"),
        ("rice", CharacterSpan("UNKNOWN", 0, 4), "Unknown"),
        ("rice", CharacterSpan("PRODUCT", 0, 8), "Invalid"),
        (
            "rice rice",
            CharacterSpan("PRODUCT", 0, 8),
            "boundaries",
        ),
    ],
)
def test_spans_to_bio_rejects_invalid_spans(
    text: str, span: CharacterSpan, message: str
) -> None:
    with pytest.raises(ValueError, match=message):
        spans_to_bio(text, [span])


@pytest.mark.parametrize(
    ("tags", "message"),
    [
        (["I-PRODUCT", "O"], "must follow"),
        (["B-PRODUCT", "I-CUSTOMER"], "must follow"),
        (["B-NOT_A_LABEL", "O"], "Invalid BIO"),
        (["O"], "Expected"),
    ],
)
def test_bio_to_spans_rejects_invalid_sequences(
    tags: list[str], message: str
) -> None:
    with pytest.raises(ValueError, match=message):
        bio_to_spans("rice flour", tags)
