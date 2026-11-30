"""Build deterministic synthetic and seed datasets with leakage controls."""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import re
from collections import Counter, defaultdict
from collections.abc import Mapping
from difflib import SequenceMatcher
from math import ceil
from pathlib import Path
from typing import Any

import yaml

from intent_ml.data.generator import GenerationError, TemplateGenerator
from intent_ml.data.validate import validate_inputs
from intent_ml.labels import INTENTS, LANGUAGES, SPAN_LABELS
from intent_ml.markup import MarkupError, ParsedMarkup, parse_markup

DEFAULT_SEED = 1729
DEFAULT_SEED_TRAIN_PERCENT = 80
SYNTHETIC_TARGETS = {"train": 10_000, "dev": 800, "test": 800}
COMPOUND_TARGET_RATIOS = {"train": 0.2, "dev": 0.2, "test": 0.2}
INTENT_MINIMUMS = {"train": 300, "dev": 50, "test": 0}
SPLITS = ("train", "dev", "test")
_SPACE = re.compile(r"\s+")
_NON_WORD = re.compile(r"[^\w\s]", re.UNICODE)
_LEAKAGE_NGRAM_SIZE = 3


def _stable_bucket(namespace: str, value: str) -> int:
    digest = hashlib.sha256(f"{namespace}:{value}".encode()).digest()
    return int.from_bytes(digest[:8], "big") % 100


def _family_split(family: str) -> str:
    bucket = _stable_bucket("family", family)
    if bucket < 80:
        return "train"
    if bucket < 90:
        return "dev"
    return "test"


def _assign_family_splits(
    families: list[dict[str, Any]],
) -> dict[str, str]:
    """Allocate families deterministically within each intent for coverage."""
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for family in families:
        grouped[family["intent"]].append(family)

    assignment: dict[str, str] = {}
    for _, intent_families in sorted(grouped.items()):
        ranked = sorted(
            intent_families,
            key=lambda family: (
                _stable_bucket("stratified-family", family["family"]),
                family["family"],
            ),
        )
        count = len(ranked)
        train_count = max(1, int(count * 0.8))
        dev_count = max(1, int(count * 0.1)) if count > 1 else 0
        test_count = count - train_count - dev_count
        if count >= 3 and test_count == 0:
            train_count -= 1
            test_count = 1
        if count == 2:
            train_count, dev_count, test_count = 1, 1, 0
        for index, family in enumerate(ranked):
            if index < train_count:
                split = "train"
            elif index < train_count + dev_count:
                split = "dev"
            else:
                split = "test"
            assignment[family["family"]] = split
    return assignment


def _allocate_intent_targets(
    tasks_by_intent: Mapping[
        str, list[tuple[dict[str, Any], int, str, int]]
    ],
    target: int,
    minimum: int,
) -> dict[str, int]:
    """Allocate a split target across available intents without exceeding capacity."""
    intents = sorted(intent for intent, tasks in tasks_by_intent.items() if tasks)
    if not intents or target <= 0:
        return {intent: 0 for intent in intents}
    capacities = {
        intent: sum(task[3] for task in tasks_by_intent[intent])
        for intent in intents
    }
    per_intent_minimum = min(minimum, target // len(intents))
    allocation = {
        intent: min(per_intent_minimum, capacities[intent]) for intent in intents
    }
    remaining = min(target, sum(capacities.values())) - sum(allocation.values())
    while remaining > 0:
        eligible = [
            intent for intent in intents if allocation[intent] < capacities[intent]
        ]
        if not eligible:
            break
        share, remainder = divmod(remaining, len(eligible))
        if share == 0:
            for intent in eligible[:remainder]:
                allocation[intent] += 1
            break
        distributed = 0
        for index, intent in enumerate(eligible):
            desired = share + (1 if index < remainder else 0)
            addition = min(desired, capacities[intent] - allocation[intent])
            allocation[intent] += addition
            distributed += addition
        if distributed == 0:
            break
        remaining -= distributed
    return allocation


def _jsonl(path: Path) -> list[tuple[int, dict[str, Any]]]:
    rows: list[tuple[int, dict[str, Any]]] = []
    with path.open(encoding="utf-8") as source:
        for line, raw in enumerate(source, start=1):
            if not raw.strip():
                continue
            try:
                value = json.loads(raw)
            except json.JSONDecodeError as error:
                raise ValueError(f"{path}:{line}: invalid JSON: {error.msg}") from error
            if not isinstance(value, dict):
                raise ValueError(f"{path}:{line}: each JSONL row must be an object")
            rows.append((line, value))
    return rows


def _load_inputs(
    root: Path,
) -> tuple[dict[str, list[dict[str, Any]]], list[dict[str, Any]]]:
    sources: dict[str, list[dict[str, Any]]] = {}
    for folder, names in (
        ("gazetteers", ("products", "customers", "honorifics", "units")),
        (
            "banks",
            (
                "qty",
                "date",
                "time",
                "order_ref",
                "edit_action",
                "status_filter",
                "low_flag",
                "fillers",
                "misspellings",
                "connectors",
            ),
        ),
    ):
        for name in names:
            path = root / folder / f"{name}.jsonl"
            sources[name] = [row for _, row in _jsonl(path)]

    template_rows: list[dict[str, Any]] = []
    for path in sorted((root / "templates").glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8")) or []
        if isinstance(data, list):
            template_rows.extend(row for row in data if isinstance(row, dict))
    return sources, template_rows


def _read_seed(
    path: Path, seed_train_percent: int
) -> tuple[list[dict[str, Any]], list[str], list[dict[str, Any]]]:
    records: list[dict[str, Any]] = []
    excluded_ids: list[str] = []
    errors: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for line, row in _jsonl(path):
        record_id = row.get("id")
        if not isinstance(record_id, str) or not record_id:
            errors.append({"line": line, "reason": "id must be a non-empty string"})
            continue
        if record_id in seen_ids:
            errors.append(
                {"line": line, "id": record_id, "reason": "duplicate seed id"}
            )
            continue
        seen_ids.add(record_id)
        unexpected = sorted(set(row) - {"id", "lang", "clauses", "category", "notes"})
        if unexpected:
            errors.append(
                {
                    "line": line,
                    "id": record_id,
                    "reason": f"unexpected fields: {', '.join(unexpected)}",
                }
            )
            continue
        invalid_metadata = next(
            (
                field
                for field in ("category", "notes")
                if field in row and not isinstance(row[field], str)
            ),
            None,
        )
        if invalid_metadata is not None:
            errors.append(
                {
                    "line": line,
                    "id": record_id,
                    "reason": f"{invalid_metadata} must be a string",
                }
            )
            continue
        language = row.get("lang")
        clauses = row.get("clauses")
        if not isinstance(language, str) or language not in LANGUAGES:
            errors.append({"line": line, "id": record_id, "reason": "invalid language"})
            continue
        if not isinstance(clauses, list) or not clauses:
            errors.append(
                {
                    "line": line,
                    "id": record_id,
                    "reason": "clauses must be non-empty",
                }
            )
            continue

        parsed_clauses: list[tuple[str, ParsedMarkup]] = []
        invalid: str | None = None
        for index, clause in enumerate(clauses, start=1):
            if not isinstance(clause, dict):
                invalid = f"clause {index} must be an object"
                break
            unexpected_clause_fields = sorted(set(clause) - {"intent", "marked"})
            if unexpected_clause_fields:
                invalid = (
                    f"clause {index} has unexpected fields: "
                    f"{', '.join(unexpected_clause_fields)}"
                )
                break
            intent = clause.get("intent")
            marked = clause.get("marked")
            if not isinstance(intent, str) or intent not in INTENTS:
                invalid = f"clause {index} has invalid intent"
                break
            if not isinstance(marked, str):
                invalid = f"clause {index} marked must be a string"
                break
            try:
                parsed_clauses.append((intent, parse_markup(marked)))
            except MarkupError as error:
                invalid = f"clause {index}: {error}"
                break
        if invalid is not None:
            errors.append({"line": line, "id": record_id, "reason": invalid})
            continue
        if _stable_bucket("seed", record_id) >= seed_train_percent:
            excluded_ids.append(record_id)
            continue

        text_parts: list[str] = []
        output_clauses: list[dict[str, Any]] = []
        cursor = 0
        for index, (intent, parsed) in enumerate(parsed_clauses):
            if index:
                text_parts.append(" ")
                cursor += 1
            start = cursor
            text_parts.append(parsed.text)
            cursor += len(parsed.text)
            end = cursor
            spans = [
                {
                    "label": span.label,
                    "text": span.text,
                    "start": start + span.start,
                    "end": start + span.end,
                    **({"subtype": span.subtype} if span.subtype else {}),
                }
                for span in parsed.spans
            ]
            output_clauses.append(
                {"intent": intent, "start": start, "end": end, "spans": spans}
            )
        text = "".join(text_parts)
        record = {
            "id": f"seed-{record_id}",
            "text": text,
            "language": language,
            "clauses": output_clauses,
            "source": "seed",
        }
        _assert_offsets(record)
        records.append(record)
    return records, excluded_ids, errors


def _to_record(
    marked: str,
    family: dict[str, Any],
    pattern_index: int,
    split: str,
    group: str,
    variation_index: int = 0,
) -> dict[str, Any]:
    parsed = parse_markup(marked)
    spans = [
        {
            "label": span.label,
            "text": span.text,
            "start": span.start,
            "end": span.end,
            **({"subtype": span.subtype} if span.subtype else {}),
        }
        for span in parsed.spans
    ]
    identity = (
        f"{split}:{family['family']}:{pattern_index}:{variation_index}:"
        f"{group}:{marked}"
    )
    record_id = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:20]
    record = {
        "id": f"synthetic-{record_id}",
        "text": parsed.text,
        "language": family["lang"],
        "clauses": [
            {
                "intent": family["intent"],
                "start": 0,
                "end": len(parsed.text),
                "spans": spans,
            }
        ],
        "source": "synthetic",
        "template_family": family["family"],
        "gazetteer_group": group,
    }
    _assert_offsets(record)
    return record


def _compound(
    first: dict[str, Any], second: dict[str, Any], connector: str
) -> dict[str, Any]:
    text = first["text"] + connector + second["text"]
    offset = len(first["text"]) + len(connector)
    clauses = [dict(first["clauses"][0])]
    shifted = dict(second["clauses"][0])
    shifted["start"] += offset
    shifted["end"] += offset
    shifted["spans"] = [
        {**span, "start": span["start"] + offset, "end": span["end"] + offset}
        for span in shifted["spans"]
    ]
    clauses.append(shifted)
    identity = f"{first['id']}:{connector}:{second['id']}"
    record = {
        "id": f"compound-{hashlib.sha256(identity.encode()).hexdigest()[:20]}",
        "text": text,
        "language": first["language"],
        "clauses": clauses,
        "source": "synthetic_compound",
        "template_families": [
            first["template_family"],
            second["template_family"],
        ],
        "gazetteer_group": first["gazetteer_group"],
    }
    _assert_offsets(record)
    return record


def _assert_offsets(record: dict[str, Any]) -> None:
    text = record["text"]
    previous_clause_end = 0
    for clause in record["clauses"]:
        if not (
            0 <= clause["start"] < clause["end"] <= len(text)
            and clause["start"] >= previous_clause_end
        ):
            raise ValueError(f"{record['id']}: invalid clause offsets")
        previous_clause_end = clause["end"]
        previous_span_end = clause["start"]
        for span in clause["spans"]:
            if not (
                clause["start"] <= span["start"] < span["end"] <= clause["end"]
                and span["start"] >= previous_span_end
                and text[span["start"] : span["end"]] == span["text"]
            ):
                raise ValueError(f"{record['id']}: invalid span offsets")
            previous_span_end = span["end"]


def normalize_for_leakage(text: str) -> str:
    return _SPACE.sub(" ", _NON_WORD.sub("", text.casefold())).strip()


def _character_ngrams(text: str) -> Counter[str]:
    return Counter(
        text[index : index + _LEAKAGE_NGRAM_SIZE]
        for index in range(max(0, len(text) - _LEAKAGE_NGRAM_SIZE + 1))
    )


def _could_meet_similarity_threshold(
    left: str,
    right: str,
    left_grams: Counter[str],
    right_grams: Counter[str],
    threshold: float,
) -> bool:
    min_length = min(len(left), len(right))
    max_length = max(len(left), len(right))
    if 2 * min_length / (min_length + max_length) < threshold:
        return False
    if left == right or min_length < 6:
        return True

    required_matches = ceil(threshold * (len(left) + len(right)) / 2)
    unmatched_characters = len(left) + len(right) - 2 * required_matches
    minimum_shared_ngrams = max(
        1, required_matches - 2 * (unmatched_characters + 1)
    )
    shared_ngrams = sum((left_grams & right_grams).values())
    return shared_ngrams >= minimum_shared_ngrams


class LeakageIndex:
    """Track unique normalized records and reject cross-split near duplicates."""

    def __init__(self, threshold: float = 0.9) -> None:
        self.threshold = threshold
        self._texts: dict[str, dict[str, str]] = {split: {} for split in SPLITS}
        self._postings: dict[str, set[tuple[str, str]]] = defaultdict(set)
        self._gram_counts: dict[str, Counter[str]] = {}

    def add_if_unique(self, split: str, record: dict[str, Any]) -> bool:
        normalized = normalize_for_leakage(record["text"])
        if not normalized:
            return False
        if normalized in self._texts[split]:
            return False
        other_splits = [candidate for candidate in SPLITS if candidate != split]
        if any(normalized in self._texts[candidate] for candidate in other_splits):
            return False

        candidate_indices: set[tuple[str, str]] = set()
        if len(normalized) < _LEAKAGE_NGRAM_SIZE:
            candidate_indices.update(
                (candidate, other_text)
                for candidate in other_splits
                for other_text in self._texts[candidate]
            )
        else:
            for ngram in _character_ngrams(normalized):
                candidate_indices.update(
                    entry
                    for entry in self._postings[ngram]
                    if entry[0] != split
                )
        gram_counts = _character_ngrams(normalized)
        for _, other_text in candidate_indices:
            if not _could_meet_similarity_threshold(
                normalized,
                other_text,
                gram_counts,
                self._gram_counts[other_text],
                self.threshold,
            ):
                continue
            matcher = SequenceMatcher(
                None, normalized, other_text, autojunk=False
            )
            if matcher.quick_ratio() >= self.threshold and (
                matcher.ratio() >= self.threshold
            ):
                return False

        self._texts[split][normalized] = record["id"]
        gram_counts = _character_ngrams(normalized)
        self._gram_counts[normalized] = gram_counts
        for ngram in gram_counts:
            self._postings[ngram].add((split, normalized))
        return True


def cross_split_duplicates(
    records_by_split: dict[str, list[dict[str, Any]]], threshold: float = 0.9
) -> dict[str, Any]:
    """Report exact and high-similarity text pairs that cross data splits."""
    seen: list[tuple[str, str, str]] = []
    postings: dict[str, dict[str, set[int]]] = {
        split: defaultdict(set) for split in SPLITS
    }
    exact: list[dict[str, str]] = []
    near: list[dict[str, str | float]] = []
    seen_grams: list[Counter[str]] = []
    for split in SPLITS:
        for record in records_by_split[split]:
            normalized = normalize_for_leakage(record["text"])
            if not normalized:
                continue
            gram_counts = _character_ngrams(normalized)
            if len(normalized) < _LEAKAGE_NGRAM_SIZE:
                candidates = {
                    index
                    for index, (other_split, _, _) in enumerate(seen)
                    if other_split != split
                }
            else:
                candidates = set()
                for ngram in gram_counts:
                    for other_split in SPLITS:
                        if other_split != split:
                            candidates.update(postings[other_split][ngram])
            for index in sorted(candidates):
                other_split, other_id, other_text = seen[index]
                if other_split == split:
                    continue
                if not _could_meet_similarity_threshold(
                    normalized,
                    other_text,
                    gram_counts,
                    seen_grams[index],
                    threshold,
                ):
                    continue
                if normalized == other_text:
                    exact.append(
                        {
                            "left_split": other_split,
                            "left_id": other_id,
                            "right_split": split,
                            "right_id": record["id"],
                        }
                    )
                    continue
                similarity = SequenceMatcher(
                    None, normalized, other_text, autojunk=False
                ).ratio()
                if similarity < threshold:
                    continue
                pair = {
                    "left_split": other_split,
                    "left_id": other_id,
                    "right_split": split,
                    "right_id": record["id"],
                }
                near.append({**pair, "similarity": round(similarity, 4)})
            index = len(seen)
            seen.append((split, record["id"], normalized))
            seen_grams.append(gram_counts)
            for ngram in gram_counts:
                postings[split][ngram].add(index)
    return {"exact": exact, "near": near, "threshold": threshold}


def _coverage(records_by_split: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    report: dict[str, Any] = {}
    for split, records in records_by_split.items():
        intents: Counter[str] = Counter()
        languages: Counter[str] = Counter()
        labels: Counter[str] = Counter()
        for record in records:
            languages[record["language"]] += 1
            for clause in record["clauses"]:
                intents[clause["intent"]] += 1
                labels.update(span["label"] for span in clause["spans"])
        report[split] = {
            "records": len(records),
            "intents": {intent: intents[intent] for intent in INTENTS},
            "languages": {language: languages[language] for language in LANGUAGES},
            "labels": {label: labels[label] for label in SPAN_LABELS},
            "class_balance": {
                "intent": dict(sorted(intents.items())),
                "language": dict(sorted(languages.items())),
                "span_label": dict(sorted(labels.items())),
            },
        }
    return report


def build_dataset(
    root: Path = Path("data"),
    output: Path = Path("data/processed"),
    *,
    seed: int = DEFAULT_SEED,
    seed_train_percent: int = DEFAULT_SEED_TRAIN_PERCENT,
) -> dict[str, Any]:
    """Generate synthetic data and prepare seed rows, without opening golden."""
    if not 1 <= seed_train_percent <= 100:
        raise ValueError("seed_train_percent must be between 1 and 100")

    validation = validate_inputs(
        root, include_seed=False, include_golden=False
    )
    if validation.issues:
        messages = [
            f"{issue.file}:{issue.line}: {issue.reason}"
            for issue in validation.issues
        ]
        raise ValueError("Input validation failed:\n" + "\n".join(messages))

    sources, families = _load_inputs(root)
    generator = TemplateGenerator(
        banks={
            name: rows
            for name, rows in sources.items()
            if name in {
                "qty",
                "date",
                "time",
                "order_ref",
                "edit_action",
                "status_filter",
                "low_flag",
                "fillers",
                "misspellings",
                "connectors",
            }
        },
        gazetteers={
            name: rows
            for name, rows in sources.items()
            if name in {"products", "customers", "units"}
        },
        rng=random.Random(seed),
    )

    records: dict[str, list[dict[str, Any]]] = {split: [] for split in SPLITS}
    generation_errors: list[dict[str, Any]] = []
    singleton_records: list[dict[str, Any]] = []
    family_splits = _assign_family_splits(families)
    family_counts: Counter[str] = Counter(family_splits.values())
    tasks_by_split_intent: dict[
        str, dict[str, list[tuple[dict[str, Any], int, str, int]]]
    ] = {split: defaultdict(list) for split in SPLITS}
    capacity_by_split_intent: dict[str, Counter[str]] = {
        split: Counter() for split in SPLITS
    }

    for family in families:
        family_name = family["family"]
        split = family_splits[family_name]
        for pattern_index, pattern in enumerate(family["patterns"]):
            try:
                capacity = generator.estimate_pattern_variants(
                    family, pattern, gazetteer_group=split
                )
                if capacity <= 0:
                    raise GenerationError("pattern has no available variants")
                task = (
                    family,
                    pattern_index,
                    pattern,
                    capacity * generator.noise_variant_count(family["lang"]),
                )
                tasks_by_split_intent[split][family["intent"]].append(task)
                capacity_by_split_intent[split][family["intent"]] += capacity
            except GenerationError as error:
                generation_errors.append(
                    {
                        "family": family_name,
                        "pattern_index": pattern_index,
                        "split": split,
                        "reason": str(error),
                    }
                )

    leakage_index = LeakageIndex()
    generated_targets: dict[str, dict[str, int]] = {}
    generated_counts: dict[str, dict[str, int]] = {}
    for split in SPLITS:
        split_tasks = tasks_by_split_intent[split]
        intent_targets = _allocate_intent_targets(
            split_tasks,
            SYNTHETIC_TARGETS[split],
            INTENT_MINIMUMS[split],
        )
        generated_targets[split] = intent_targets
        generated_counts[split] = {intent: 0 for intent in INTENTS}
        for intent, target in intent_targets.items():
            tasks = sorted(
                split_tasks[intent],
                key=lambda task: (task[0]["family"], task[1]),
            )
            attempts_by_task = [0] * len(tasks)
            task_cursor = 0
            attempts = 0
            max_attempts = max(1_000, target * 40)
            stagnant_attempts = 0
            while (
                generated_counts[split][intent] < target
                and attempts < max_attempts
                and stagnant_attempts < max(500, len(tasks) * 50)
            ):
                task_index = task_cursor % len(tasks)
                family, pattern_index, pattern, capacity = tasks[task_index]
                task_cursor += 1
                if attempts_by_task[task_index] >= capacity:
                    if all(
                        attempts_by_task[index] >= task[3]
                        for index, task in enumerate(tasks)
                    ):
                        break
                    continue
                variation_index = attempts_by_task[task_index]
                attempts_by_task[task_index] += 1
                attempts += 1
                try:
                    marked = generator.generate(
                        family, pattern, gazetteer_group=split
                    )
                    marked = generator.add_noise_variant(
                        marked, family["lang"], variation_index
                    )
                    record = _to_record(
                        marked,
                        family,
                        pattern_index,
                        split,
                        split,
                        variation_index,
                    )
                except GenerationError as error:
                    generation_errors.append(
                        {
                            "family": family["family"],
                            "pattern_index": pattern_index,
                            "split": split,
                            "reason": str(error),
                        }
                    )
                    continue
                if leakage_index.add_if_unique(split, record):
                    singleton_records.append(record)
                    records[split].append(record)
                    generated_counts[split][intent] += 1
                    stagnant_attempts = 0
                else:
                    stagnant_attempts += 1

    connector_rows = sources["connectors"]
    by_bucket: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for record in singleton_records:
        by_bucket[(record["gazetteer_group"], record["language"])].append(record)

    compound_count_by_split = {split: 0 for split in SPLITS}
    compound_rng = random.Random(seed + 1)
    buckets_by_split: dict[
        str, list[tuple[str, list[dict[str, Any]], list[str]]]
    ] = {split: [] for split in SPLITS}
    for (split, language), bucket in sorted(by_bucket.items()):
        connectors = [
            row["text"]
            for row in connector_rows
            if row.get("lang") == language and isinstance(row.get("text"), str)
        ]
        if connectors:
            buckets_by_split[split].append((language, bucket, connectors))

    for split in SPLITS:
        buckets = buckets_by_split[split]
        if not buckets:
            continue
        target_count = int(SYNTHETIC_TARGETS[split] * COMPOUND_TARGET_RATIOS[split])
        attempts = 0
        max_attempts = max(100, target_count * 30)
        stagnant_attempts = 0
        while (
            compound_count_by_split[split] < target_count
            and attempts < max_attempts
            and stagnant_attempts < max(100, target_count * 10)
        ):
            attempts += 1
            _, bucket, connectors = compound_rng.choice(buckets)
            left = compound_rng.choice(bucket)
            right_candidates = [
                candidate
                for candidate in bucket
                if candidate["template_family"] != left["template_family"]
            ]
            if not right_candidates:
                break
            right = compound_rng.choice(right_candidates)
            connector = compound_rng.choice(connectors)
            compound = _compound(left, right, connector)
            if leakage_index.add_if_unique(split, compound):
                records[split].append(compound)
                compound_count_by_split[split] += 1
                stagnant_attempts = 0
            else:
                stagnant_attempts += 1

    compound_count = sum(compound_count_by_split.values())

    seed_records, excluded_seed_ids, seed_errors = _read_seed(
        root / "seed" / "seed.jsonl", seed_train_percent
    )
    records["train"].extend(seed_records)
    for split in SPLITS:
        records[split].sort(key=lambda row: row["id"])

    leakage = cross_split_duplicates(records)
    capacity_by_split = {
        split: {
            "by_intent": {
                intent: capacity_by_split_intent[split][intent]
                for intent in INTENTS
            },
            "total": sum(capacity_by_split_intent[split].values()),
        }
        for split in SPLITS
    }
    coverage = _coverage(records)
    missing_intents = [
        intent
        for intent in INTENTS
        if not any(
            task[0]["intent"] == intent
            for split_tasks in tasks_by_split_intent.values()
            for tasks in split_tasks.values()
            for task in tasks
        )
    ]
    minimum_gaps = {
        split: {
            intent: max(
                0,
                INTENT_MINIMUMS[split]
                - coverage[split]["intents"][intent],
            )
            for intent in INTENTS
            if INTENT_MINIMUMS[split]
            and coverage[split]["intents"][intent] < INTENT_MINIMUMS[split]
        }
        for split in SPLITS
    }
    synthetic_counts: dict[str, int] = {}
    for split in SPLITS:
        count = 0
        for row in records[split]:
            source = row.get("source")
            if isinstance(source, str) and source in {
                "synthetic",
                "synthetic_compound",
            }:
                count += 1
        synthetic_counts[split] = count
    uncapped_capacity_total = sum(
        sum(capacity_by_split_intent[split].values()) for split in SPLITS
    )
    report = {
        "schema_version": 1,
        "seed": seed,
        "seed_train_percent": seed_train_percent,
        "split_strategy": (
            "deterministic per-intent family allocation: train 80%, dev 10%, "
            "test 10%, with at least one family in each split where available"
        ),
        "gazetteer_group_policy": "only rows whose group matches the family split",
        "seed_policy": "sha256 seed-id bucket selects train records only",
        "golden_policy": "not opened or used by data generation",
        "families_by_split": dict(sorted(family_counts.items())),
        "missing_template_intents": missing_intents,
        "uncapped_pattern_capacity": {
            "definition": (
                "upper-bound sum of placeholder combinations per assigned "
                "pattern before noise, compounds, or cross-split duplicate filtering"
            ),
            "by_split": capacity_by_split,
            "total": uncapped_capacity_total,
        },
        "synthetic_targets": {
            split: {
                "single_clause_target": SYNTHETIC_TARGETS[split],
                "compound_target": int(
                    SYNTHETIC_TARGETS[split] * COMPOUND_TARGET_RATIOS[split]
                ),
                "actual_synthetic_records": synthetic_counts[split],
            }
            for split in SPLITS
        },
        "single_clause_generation_by_intent": {
            split: generated_counts[split] for split in SPLITS
        },
        "single_clause_targets_by_intent": {
            split: generated_targets[split] for split in SPLITS
        },
        "minimum_intent_coverage_gaps": minimum_gaps,
        "seed_records_added_to_train": len(seed_records),
        "seed_records_excluded_by_hash": len(excluded_seed_ids),
        "excluded_seed_ids": sorted(excluded_seed_ids),
        "invalid_seed_records_skipped": seed_errors,
        "synthetic_single_clause_records": len(singleton_records),
        "synthetic_compound_records": compound_count,
        "synthetic_compound_records_by_split": compound_count_by_split,
        "generation_skips": generation_errors,
        "coverage": coverage,
        "cross_split_duplicates": leakage,
    }

    output.mkdir(parents=True, exist_ok=True)
    for split in SPLITS:
        output_path = output / f"{split}.jsonl"
        with output_path.open("w", encoding="utf-8") as sink:
            for record in records[split]:
                serialized = json.dumps(record, ensure_ascii=False, sort_keys=True)
                sink.write(f"{serialized}\n")
    (output / "data_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("data"))
    parser.add_argument("--output", type=Path, default=Path("data/processed"))
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument(
        "--seed-train-percent",
        type=int,
        default=DEFAULT_SEED_TRAIN_PERCENT,
    )
    args = parser.parse_args()
    try:
        report = build_dataset(
            args.root,
            args.output,
            seed=args.seed,
            seed_train_percent=args.seed_train_percent,
        )
    except (OSError, ValueError, yaml.YAMLError) as error:
        parser.exit(1, f"data build failed: {error}\n")

    for split in SPLITS:
        coverage = report["coverage"][split]
        print(
            f"{split}: records={coverage['records']} "
            f"intents={coverage['class_balance']['intent']}"
        )
    print(
        "generation skips="
        f"{len(report['generation_skips'])}, invalid seed records="
        f"{len(report['invalid_seed_records_skipped'])}, "
        "cross-split exact duplicates="
        f"{len(report['cross_split_duplicates']['exact'])}, "
        "near duplicates="
        f"{len(report['cross_split_duplicates']['near'])}"
    )
    print(f"processed outputs: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
