import pytest

from intent_ml.markup import (
    MarkupError,
    MarkupSpan,
    ParsedMarkup,
    parse_markup,
    render_markup,
    round_trip,
)


def test_markup_round_trip_preserves_unicode_offsets_and_adjacent_spans() -> None:
    marked = (
        "कल [[TIME_EXPR:subah]] [[QTY:dedh sau]][[UNIT:peti]] "
        "[[EDIT_ACTION/add_item:aur add kar do]]"
    )

    parsed = round_trip(marked)

    assert render_markup(parsed) == marked
    assert parsed.text == "कल subah dedh saupeti aur add kar do"
    assert parsed.spans[0] == MarkupSpan(
        "TIME_EXPR", "subah", 3, 8
    )
    assert parsed.spans[-1].subtype == "add_item"
    assert parsed.text[parsed.spans[-1].start : parsed.spans[-1].end] == (
        "aur add kar do"
    )


@pytest.mark.parametrize(
    ("marked", "message"),
    [
        ("[[PRODUCT:oil", "Unclosed"),
        ("oil]]", "Unmatched closing"),
        ("[[UNKNOWN:oil]]", "Unknown span label"),
        ("[[PRODUCT:outer [[QTY:1]]]]", "Nested"),
        ("[[PRODUCT:oil]]]]", "Unmatched closing"),
        ("[[EDIT_ACTION:cancel]]", "requires a valid subtype"),
        ("[[EDIT_ACTION/undo:undo]]", "requires a valid subtype"),
        ("[[PRODUCT/cancel:oil]]", "only allowed"),
        ("[[:oil]]", "Unknown span label"),
        ("[[PRODUCT:]]", "must not be empty"),
    ],
)
def test_parse_markup_rejects_malformed_annotations(
    marked: str, message: str
) -> None:
    with pytest.raises(MarkupError, match=message):
        parse_markup(marked)


def test_render_markup_rejects_overlapping_or_inconsistent_spans() -> None:
    overlapping = ParsedMarkup(
        "rice flour",
        (
            MarkupSpan("PRODUCT", "rice", 0, 4),
            MarkupSpan("PRODUCT", "flour", 3, 8),
        ),
    )
    inconsistent = ParsedMarkup(
        "rice", (MarkupSpan("PRODUCT", "oil", 0, 3),)
    )

    with pytest.raises(MarkupError, match="non-overlapping"):
        render_markup(overlapping)
    with pytest.raises(MarkupError, match="does not match"):
        render_markup(inconsistent)


def test_plain_text_cannot_contain_reserved_delimiters() -> None:
    with pytest.raises(MarkupError, match="Unmatched closing"):
        parse_markup("literal ]] text")
