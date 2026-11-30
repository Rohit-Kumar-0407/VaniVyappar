from collections.abc import Sequence

import pytest

from intent_ml.data.generator import GenerationError, TemplateGenerator
from intent_ml.markup import parse_markup


class ScriptedRandom:
    def __init__(self, picks: Sequence[str] = ()) -> None:
        self._picks = iter(picks)

    def choice(self, seq: Sequence[str]) -> str:
        selected = next(self._picks)
        assert selected in seq
        return selected

    def sample(
        self, population: Sequence[dict[str, object]], k: int
    ) -> list[dict[str, object]]:
        return list(population[:k])


def _family(
    intent: str = "create_order",
    subtype: str | None = None,
    language: str = "en",
) -> dict[str, object]:
    family: dict[str, object] = {
        "family": "test-family",
        "intent": intent,
        "lang": language,
    }
    if subtype is not None:
        family["subtype"] = subtype
    return family


def test_generator_filters_edit_action_rows_and_emits_subtype_markup() -> None:
    generator = TemplateGenerator(
        banks={
            "edit_action": [
                {"text": "aur jod do", "lang": "hinglish", "subtype": "add_item"},
                {"text": "hata do", "lang": "hinglish", "subtype": "remove_item"},
            ]
        },
        gazetteers={},
        rng=ScriptedRandom(["hata do"]),
    )

    marked = generator.generate(
        _family("edit_order", "remove_item", "hinglish"), "{EDIT_ACTION}"
    )

    assert marked == "[[EDIT_ACTION/remove_item:hata do]]"
    parsed = parse_markup(marked)
    assert parsed.spans[0].subtype == "remove_item"


def test_literal_only_pattern_needs_no_placeholder_sources() -> None:
    generator = TemplateGenerator(banks={}, gazetteers={})

    assert generator.generate(_family(), "Just confirm the order.") == (
        "Just confirm the order."
    )


def test_noise_variants_cycle_through_available_fillers() -> None:
    generator = TemplateGenerator(
        banks={
            "fillers": [
                {"text": "umm", "lang": "en"},
                {"text": "actually", "lang": "en"},
            ]
        },
        gazetteers={},
    )

    variants = [
        generator.add_noise_variant("Check this now", "en", index)
        for index in range(generator.noise_variant_count("en"))
    ]

    assert variants == [
        "Check this now",
        "umm Check this now",
        "actually Check this now",
        "Check this now umm",
        "Check this now actually",
        "Check this now",
    ]


def test_repeated_non_product_placeholders_are_sampled_independently() -> None:
    generator = TemplateGenerator(
        banks={"qty": [{"text": "two", "lang": "en"}, {"text": "five", "lang": "en"}]},
        gazetteers={},
        rng=ScriptedRandom(["two", "five"]),
    )

    marked = generator.generate(_family(), "{QTY} and {QTY}")

    assert marked == "[[QTY:two]] and [[QTY:five]]"
    assert [span.text for span in parse_markup(marked).spans] == ["two", "five"]


def test_repeated_products_are_distinct() -> None:
    generator = TemplateGenerator(
        banks={},
        gazetteers={
            "products": [
                {"canonical": "rice", "variants": ["rice"], "script_variants": {}},
                {"canonical": "oil", "variants": ["oil"], "script_variants": {}},
            ]
        },
        rng=ScriptedRandom(["rice", "oil"]),
    )

    marked = generator.generate(_family(), "{PRODUCT} and {PRODUCT}")

    spans = parse_markup(marked).spans
    assert [span.text for span in spans] == ["rice", "oil"]


def test_repeated_products_fail_when_not_enough_distinct_entities() -> None:
    generator = TemplateGenerator(
        banks={},
        gazetteers={
            "products": [
                {"canonical": "rice", "variants": ["rice"], "script_variants": {}}
            ]
        },
    )

    with pytest.raises(GenerationError, match="distinct products"):
        generator.generate(_family(), "{PRODUCT} plus {PRODUCT}")


def test_repeated_product_capacity_counts_distinct_entities_and_surfaces() -> None:
    generator = TemplateGenerator(
        banks={},
        gazetteers={
            "products": [
                {
                    "canonical": "rice",
                    "variants": ["rice", "oil"],
                    "script_variants": {},
                    "group": "train",
                },
                {
                    "canonical": "flour",
                    "variants": ["oil", "flour"],
                    "script_variants": {},
                    "group": "train",
                },
            ]
        },
    )

    assert generator.estimate_pattern_variants(
        _family(), "{PRODUCT} and {PRODUCT}", gazetteer_group="train"
    ) == 6
