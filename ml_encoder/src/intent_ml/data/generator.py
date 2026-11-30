"""Reproducible template rendering into marked utterance text."""

from __future__ import annotations

import random
import re
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from math import factorial
from typing import Protocol

from intent_ml.labels import EDIT_ACTION_VALUES, INTENTS, SPAN_LABELS
from intent_ml.markup import MarkupError, parse_markup

_PLACEHOLDER = re.compile(r"\{([^{}]+)\}")
_BANKS_BY_LABEL = {
    "QTY": "qty",
    "DATE_EXPR": "date",
    "TIME_EXPR": "time",
    "ORDER_REF": "order_ref",
    "EDIT_ACTION": "edit_action",
    "STATUS_FILTER": "status_filter",
    "LOW_FLAG": "low_flag",
}
_GAZETTEERS_BY_LABEL = {
    "PRODUCT": "products",
    "CUSTOMER": "customers",
    "UNIT": "units",
}
_EDIT_ACTION_SUBTYPES = frozenset(EDIT_ACTION_VALUES)


class RandomSource(Protocol):
    def choice(self, seq: Sequence[str]) -> str:
        ...

    def sample(
        self, population: Sequence[dict[str, object]], k: int
    ) -> list[dict[str, object]]:
        ...


class GenerationError(ValueError):
    """Raised when a template cannot be filled from the supplied source rows."""


def _surfaces(
    label: str, row: Mapping[str, object], language: str | None = None
) -> list[str]:
    if label in {"PRODUCT", "CUSTOMER"}:
        values: list[str] = []
        script_variants = row.get("script_variants")
        if language is not None and isinstance(script_variants, dict):
            variants_for_language = script_variants.get(language)
            if isinstance(variants_for_language, list):
                values.extend(
                    value
                    for value in variants_for_language
                    if isinstance(value, str) and value
                )
        variants = row.get("variants")
        if not values and isinstance(variants, list):
            values.extend(
                value for value in variants if isinstance(value, str) and value
            )
        if isinstance(script_variants, dict) and not values:
            for entries in script_variants.values():
                if isinstance(entries, list):
                    values.extend(
                        value for value in entries if isinstance(value, str) and value
                    )
        canonical = row.get("canonical")
        if not values and isinstance(canonical, str) and canonical:
            values.append(canonical)
        return list(dict.fromkeys(values))

    text = row.get("text")
    return [text] if isinstance(text, str) and text else []


def _literal_replacement(value: str) -> Callable[[re.Match[str]], str]:
    def replace(_: re.Match[str]) -> str:
        return value

    return replace


class TemplateGenerator:
    """Fill template placeholders from approved gazetteer and phrase-bank rows."""

    def __init__(
        self,
        banks: Mapping[str, Sequence[Mapping[str, object]]],
        gazetteers: Mapping[str, Sequence[Mapping[str, object]]],
        *,
        seed: int = 0,
        rng: RandomSource | None = None,
    ) -> None:
        self._banks = banks
        self._gazetteers = gazetteers
        self._rng = rng if rng is not None else random.Random(seed)

    def choose(self, values: Sequence[str]) -> str:
        """Choose one candidate using the generator's reproducible RNG."""
        return self._rng.choice(values)

    def estimate_pattern_variants(
        self,
        family: Mapping[str, object],
        pattern: str,
        *,
        gazetteer_group: str,
    ) -> int:
        """Return an upper bound on unique placeholder combinations."""
        language = family.get("lang")
        if not isinstance(language, str):
            raise GenerationError("template family has an invalid language")
        placeholders = _PLACEHOLDER.findall(pattern)
        counts: dict[str, int] = {}
        for label in placeholders:
            counts[label] = counts.get(label, 0) + 1

        capacity = 1
        for label, occurrences in counts.items():
            if label != "PRODUCT":
                candidates = self._candidates(
                    label, family, gazetteer_group=gazetteer_group
                )
                capacity *= len(candidates) ** occurrences
                continue
            rows = self._entity_rows(label, gazetteer_group, language)
            options = [
                (str(row.get("canonical")), _surfaces(label, row, language))
                for row in rows
            ]
            if occurrences > len(options):
                return 0
            surface_counts = Counter(
                surface for _, surfaces in options for surface in surfaces
            )
            if occurrences == 1:
                capacity *= sum(surface_counts.values())
                continue
            if occurrences == 2:
                total_surfaces = sum(surface_counts.values())
                entity_pair_upper_bound = sum(
                    len(surfaces) * (total_surfaces - len(surfaces))
                    for _, surfaces in options
                )
                repeated_surface_pairs = sum(
                    count * (count - 1) for count in surface_counts.values()
                )
                capacity *= entity_pair_upper_bound - repeated_surface_pairs
                continue

            entity_combinations = [1] + [0] * occurrences
            for _, surfaces in options:
                for count in range(occurrences, 0, -1):
                    entity_combinations[count] += (
                        entity_combinations[count - 1] * len(surfaces)
                    )
            entity_upper_bound = (
                entity_combinations[occurrences] * factorial(occurrences)
            )
            surface_upper_bound = (
                factorial(len(surface_counts))
                // factorial(len(surface_counts) - occurrences)
                if len(surface_counts) >= occurrences
                else 0
            )
            capacity *= min(entity_upper_bound, surface_upper_bound)
        return capacity

    def noise_variant_count(self, language: str) -> int:
        """Return the deterministic base, filler, and spelling variation count."""
        fillers = self._fillers(language)
        return 2 * len(fillers) + 2

    def _fillers(self, language: str) -> list[str]:
        values: list[str] = []
        for row in self._banks.get("fillers", ()):
            text = row.get("text")
            if (
                row.get("lang") == language
                and isinstance(text, str)
                and text.strip()
            ):
                values.append(text.strip())
        return list(dict.fromkeys(values))

    def add_noise_variant(self, marked: str, language: str, variant: int) -> str:
        """Apply deterministic filler or source-bank spelling variation."""
        fillers = self._fillers(language)
        mode = variant % self.noise_variant_count(language)
        if mode == 0:
            return marked
        if 1 <= mode <= len(fillers):
            return f"{fillers[mode - 1]} {marked}"
        if len(fillers) < mode <= 2 * len(fillers):
            return f"{marked} {fillers[mode - len(fillers) - 1]}"

        parsed = parse_markup(marked)
        output: list[str] = []
        cursor = 0
        changed = False
        for span in parsed.spans:
            output.append(parsed.text[cursor : span.start])
            value = span.text
            if not changed:
                for row in self._banks.get("misspellings", ()):
                    canonical = row.get("canonical")
                    variants = row.get("variants")
                    if not isinstance(canonical, str) or not isinstance(variants, list):
                        continue
                    replacements = [
                        item
                        for item in variants
                        if isinstance(item, str)
                        and item
                        and item.casefold() != canonical.casefold()
                    ]
                    if not replacements or not re.search(
                        re.escape(canonical), value, re.IGNORECASE
                    ):
                        continue
                    replacement = self._rng.choice(replacements)
                    value = re.sub(
                        re.escape(canonical),
                        _literal_replacement(replacement),
                        value,
                        count=1,
                        flags=re.IGNORECASE,
                    )
                    changed = value != span.text
                    break
            header = span.label
            if span.subtype is not None:
                header = f"{header}/{span.subtype}"
            output.append(f"[[{header}:{value}]]")
            cursor = span.end
        output.append(parsed.text[cursor:])
        if not changed:
            return marked
        varied = "".join(output)
        parse_markup(varied)
        return varied

    def generate(
        self,
        family: Mapping[str, object],
        pattern: str,
        *,
        gazetteer_group: str | None = None,
    ) -> str:
        """Render one pattern as strict inline markup with generated raw spans."""
        family_name = family.get("family", "<unnamed>")
        intent = family.get("intent")
        subtype = family.get("subtype")
        if not isinstance(intent, str) or intent not in INTENTS:
            raise GenerationError(f"{family_name}: invalid or missing intent")
        if intent == "edit_order":
            if not isinstance(subtype, str) or subtype not in EDIT_ACTION_VALUES:
                raise GenerationError(
                    f"{family_name}: edit_order requires a valid subtype"
                )
        elif "subtype" in family:
            raise GenerationError(
                f"{family_name}: subtype is only allowed for edit_order"
            )

        language = family.get("lang")
        if not isinstance(language, str):
            raise GenerationError(f"{family_name}: invalid or missing language")

        matches = list(_PLACEHOLDER.finditer(pattern))
        unmatched = re.sub(r"\{[^{}]+\}", "", pattern)
        if "{" in unmatched or "}" in unmatched:
            raise GenerationError(f"{family_name}: pattern contains malformed braces")

        placeholders = [match.group(1) for match in matches]
        for label in placeholders:
            if label not in SPAN_LABELS:
                raise GenerationError(f"{family_name}: unknown placeholder {{{label}}}")

        products = [label for label in placeholders if label == "PRODUCT"]
        product_rows = (
            self._entity_rows("PRODUCT", gazetteer_group, language) if products else []
        )
        if len(product_rows) < len(products):
            raise GenerationError(
                f"{family_name}: needs {len(products)} distinct products, "
                f"found {len(product_rows)}"
            )
        selected_products = iter(self._rng.sample(product_rows, len(products)))

        output: list[str] = []
        cursor = 0
        used_product_surfaces: set[str] = set()
        for match in matches:
            label = match.group(1)
            output.append(pattern[cursor : match.start()])
            if label == "PRODUCT":
                row = next(selected_products)
                candidates = [
                    surface
                    for surface in _surfaces(label, row, language)
                    if surface not in used_product_surfaces
                ]
                if not candidates:
                    raise GenerationError(
                        f"{family_name}: cannot render distinct repeated PRODUCT spans"
                    )
                value = self._rng.choice(candidates)
                used_product_surfaces.add(value)
            else:
                candidates = self._candidates(
                    label, family, gazetteer_group=gazetteer_group
                )
                if not candidates:
                    raise GenerationError(
                        f"{family_name}: no candidates for {{{label}}}"
                    )
                value = self._rng.choice(candidates)

            header = label
            if label == "EDIT_ACTION":
                header = f"{label}/{subtype}"
            output.append(f"[[{header}:{value}]]")
            cursor = match.end()

        output.append(pattern[cursor:])
        marked = "".join(output)
        try:
            parse_markup(marked)
        except MarkupError as error:
            raise GenerationError(
                f"{family_name}: generated invalid markup: {error}"
            ) from error
        return marked

    def _entity_rows(
        self, label: str, group: str | None, language: str
    ) -> list[dict[str, object]]:
        source_name = _GAZETTEERS_BY_LABEL[label]
        source_rows = self._gazetteers.get(source_name, ())
        if label == "UNIT":
            matching = [
                row
                for row in source_rows
                if row.get("script") == language or language == "mixed"
            ]
            return [dict(row) for row in matching if _surfaces(label, row)]

        matching = [
            row
            for row in source_rows
            if group is None or row.get("group") == group
        ]
        if label != "PRODUCT":
            return [
                dict(row)
                for row in matching
                if _surfaces(label, row, language)
            ]

        rows_by_canonical: dict[str, dict[str, object]] = {}
        for row in matching:
            canonical = row.get("canonical")
            if (
                isinstance(canonical, str)
                and canonical
                and _surfaces(label, row, language)
            ):
                rows_by_canonical.setdefault(canonical, dict(row))
        return list(rows_by_canonical.values())

    def _candidates(
        self,
        label: str,
        family: Mapping[str, object],
        *,
        gazetteer_group: str | None,
    ) -> list[str]:
        language = family.get("lang")
        if not isinstance(language, str):
            raise GenerationError("template family has an invalid language")
        if label in _GAZETTEERS_BY_LABEL:
            rows = self._entity_rows(label, gazetteer_group, language)
        else:
            source_name = _BANKS_BY_LABEL[label]
            rows = [
                dict(row)
                for row in self._banks.get(source_name, ())
                if row.get("lang") == language
            ]
            if label == "EDIT_ACTION":
                subtype = family.get("subtype")
                if subtype not in _EDIT_ACTION_SUBTYPES:
                    raise GenerationError("EDIT_ACTION requires a valid family subtype")
                rows = [row for row in rows if row.get("subtype") == subtype]

        values: list[str] = []
        for row in rows:
            values.extend(_surfaces(label, row, language))
        return list(dict.fromkeys(values))
