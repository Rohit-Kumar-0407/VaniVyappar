import json
from collections.abc import Mapping, Sequence
from pathlib import Path

from intent_ml.data.build import (
    _allocate_intent_targets,
    _assign_family_splits,
    _family_split,
    _stable_bucket,
    build_dataset,
    cross_split_duplicates,
)


def _write_jsonl(path: Path, rows: Sequence[Mapping[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )


def _family_name_for_split(split: str, index: int) -> str:
    candidate_index = 0
    while True:
        candidate = f"family-{candidate_index:04d}"
        if _family_split(candidate) == split:
            if index == 0:
                return candidate
            index -= 1
        candidate_index += 1


def _seed_id_below(threshold: int, want_below: bool) -> str:
    index = 0
    while True:
        candidate = f"seed-{index}"
        if (_stable_bucket("seed", candidate) < threshold) == want_below:
            return candidate
        index += 1


def _write_inputs(root: Path) -> tuple[str, str]:
    for folder, names in (
        ("gazetteers", ("products", "customers")),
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
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("", encoding="utf-8")
    for name in ("honorifics", "units"):
        path = root / "gazetteers" / f"{name}.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("", encoding="utf-8")

    products: list[dict[str, object]] = [
        {
            "canonical": f"product-{split}",
            "variants": [f"product-{split}"],
            "script_variants": {"hi": [], "hinglish": [], "en": []},
            "group": split,
            "ambiguous_with": [],
        }
        for split in ("train", "dev", "test")
    ]
    _write_jsonl(root / "gazetteers/products.jsonl", products)
    customers: list[dict[str, object]] = [
        {
            "canonical": f"customer-{split}",
            "variants": [f"customer-{split}"],
            "script_variants": {"hi": [], "hinglish": [], "en": []},
            "group": split,
            "ambiguous_with": [],
        }
        for split in ("train", "dev", "test")
    ]
    _write_jsonl(root / "gazetteers/customers.jsonl", customers)
    _write_jsonl(
        root / "gazetteers/units.jsonl",
        [{"text": "kg", "script": "en", "kind": "unit"}],
    )
    _write_jsonl(
        root / "gazetteers/honorifics.jsonl",
        [{"text": "ji", "script": "en", "kind": "honorific"}],
    )

    bank_files = (
        "qty",
        "date",
        "time",
        "order_ref",
        "status_filter",
        "low_flag",
        "fillers",
        "connectors",
    )
    for name in bank_files:
        entries = [
            {"text": " and ", "lang": "en"}
            if name == "connectors"
            else {"text": f"{name}-value", "lang": "en"}
        ]
        _write_jsonl(root / f"banks/{name}.jsonl", entries)
    _write_jsonl(
        root / "banks/edit_action.jsonl",
        [
            {"text": "add item", "lang": "en", "subtype": "add_item"},
            {"text": "cancel order", "lang": "en", "subtype": "cancel"},
        ],
    )
    _write_jsonl(
        root / "banks/misspellings.jsonl",
        [{"canonical": "product", "variants": ["prod"]}],
    )

    families: list[dict[str, object]] = []
    for split in ("train", "dev", "test"):
        for family_index in range(2):
            family: dict[str, object] = {
                "family": _family_name_for_split(split, family_index),
                "intent": "create_order" if family_index == 0 else "other",
                "lang": "en",
                "patterns": [
                    "Add {QTY} {UNIT} of {PRODUCT}"
                    if family_index == 0
                    else "Check this now"
                ],
            }
            families.append(family)
    template = root / "templates/templates.yaml"
    template.parent.mkdir(parents=True, exist_ok=True)
    import yaml

    template.write_text(yaml.safe_dump(families), encoding="utf-8")

    good_id = _seed_id_below(50, True)
    excluded_id = _seed_id_below(50, False)
    seed_rows = [
        {
            "id": good_id,
            "lang": "en",
            "category": "must not enter features",
            "notes": "also ignored",
            "clauses": [
                {"intent": "add_stock", "marked": "Add [[QTY:3]] kg"}
            ],
        },
        {
            "id": excluded_id,
            "lang": "en",
            "clauses": [{"intent": "other", "marked": "Hello"}],
        },
        {
            "id": "bad-seed",
            "lang": "en",
            "clauses": [{"intent": "other", "marked": "[[PRODUCT:broken"}],
        },
    ]
    _write_jsonl(root / "seed/seed.jsonl", seed_rows)
    golden = root / "golden/golden.jsonl"
    golden.parent.mkdir(parents=True, exist_ok=True)
    golden.write_text(
        '{"id":"golden-private","lang":"en","clauses":[]}\n',
        encoding="utf-8",
    )
    return good_id, excluded_id


def test_build_splits_by_family_group_and_seed_hash_and_preserves_offsets(
    tmp_path: Path, monkeypatch
) -> None:
    root = tmp_path / "input"
    output = tmp_path / "processed"
    included_seed, excluded_seed = _write_inputs(root)
    opened: list[Path] = []
    original_open = Path.open

    def tracking_open(path: Path, *args, **kwargs):
        opened.append(path)
        if path.name == "golden.jsonl":
            raise AssertionError("data builder must never open the golden set")
        return original_open(path, *args, **kwargs)

    monkeypatch.setattr(Path, "open", tracking_open)
    report = build_dataset(root, output, seed=7, seed_train_percent=50)

    records: dict[str, list[dict[str, object]]] = {}
    for split in ("train", "dev", "test"):
        path = output / f"{split}.jsonl"
        records[split] = [json.loads(line) for line in path.read_text().splitlines()]
    all_records = [row for rows in records.values() for row in rows]

    assert not any(path.name == "golden.jsonl" for path in opened)
    seed_rows = [row for row in records["train"] if row["source"] == "seed"]
    assert [row["id"] for row in seed_rows] == [f"seed-{included_seed}"]
    assert "category" not in seed_rows[0]
    assert "notes" not in seed_rows[0]
    assert all(
        row["source"] != "seed"
        for split in ("dev", "test")
        for row in records[split]
    )
    assert report["excluded_seed_ids"] == [excluded_seed]
    assert report["invalid_seed_records_skipped"][0]["id"] == "bad-seed"

    family_splits: dict[str, set[str]] = {}
    for split, rows in records.items():
        for row in rows:
            if row["source"] == "synthetic":
                family = row["template_family"]
                assert isinstance(family, str)
                family_splits.setdefault(family, set()).add(split)
                assert row["gazetteer_group"] == split
                assert family in report_family_for_split(root, split)
    assert all(len(splits) == 1 for splits in family_splits.values())

    product_split_by_text = {
        surface: split
        for split in ("train", "dev", "test")
        for surface in (f"product-{split}", f"prod-{split}")
    }
    for row in all_records:
        text = row["text"]
        assert isinstance(text, str)
        clauses = row["clauses"]
        assert isinstance(clauses, list)
        for clause in clauses:
            assert isinstance(clause, dict)
            clause_start = clause["start"]
            clause_end = clause["end"]
            assert isinstance(clause_start, int)
            assert isinstance(clause_end, int)
            assert text[clause_start:clause_end].strip()
            spans = clause["spans"]
            assert isinstance(spans, list)
            for span in spans:
                assert isinstance(span, dict)
                span_start = span["start"]
                span_end = span["end"]
                span_text = span["text"]
                assert isinstance(span_start, int)
                assert isinstance(span_end, int)
                assert isinstance(span_text, str)
                assert text[span_start:span_end] == span_text
                if span["label"] == "PRODUCT":
                    gazetteer_group = row["gazetteer_group"]
                    assert isinstance(gazetteer_group, str)
                    assert product_split_by_text[span_text] == gazetteer_group
    assert report["synthetic_compound_records"] >= 1
    assert any(
        isinstance(row["clauses"], list) and len(row["clauses"]) == 2
        for row in all_records
    )
    assert report["coverage"]["train"]["class_balance"]["intent"]["add_stock"] == 1


def report_family_for_split(root: Path, split: str) -> set[str]:
    import yaml

    families = yaml.safe_load((root / "templates/templates.yaml").read_text())
    assert isinstance(families, list)
    assignments = _assign_family_splits(families)
    return {
        family["family"]
        for family in families
        if isinstance(family, dict)
        and isinstance(family.get("family"), str)
        if assignments[family["family"]] == split
    }


def test_family_assignment_stratifies_each_intent_without_splitting_families() -> None:
    families = [
        {"family": f"{intent}-{index}", "intent": intent}
        for intent in ("add_stock", "check_stock")
        for index in range(10)
    ]

    assignments = _assign_family_splits(families)

    for intent in ("add_stock", "check_stock"):
        splits = {
            assignments[family["family"]]
            for family in families
            if family["intent"] == intent
        }
        assert splits == {"train", "dev", "test"}
    assert assignments == _assign_family_splits(families)


def test_intent_targets_respect_capacity_and_per_intent_floor() -> None:
    tasks = {
        "add_stock": [({}, 0, "Add {QTY}", 1_000)],
        "check_stock": [({}, 0, "Check {PRODUCT}", 2_000)],
        "list_orders": [({}, 0, "List orders", 10)],
    }

    allocation = _allocate_intent_targets(tasks, target=1_000, minimum=100)

    assert allocation["add_stock"] >= 100
    assert allocation["check_stock"] >= 100
    assert allocation["list_orders"] == 10
    assert allocation["add_stock"] == allocation["check_stock"]
    assert sum(allocation.values()) == 1_000


def test_build_reports_capacity_and_missing_intents_without_claiming_coverage(
    tmp_path: Path,
) -> None:
    root = tmp_path / "input"
    _write_inputs(root)

    report = build_dataset(root, tmp_path / "processed", seed=29)

    assert report["uncapped_pattern_capacity"]["total"] > 0
    assert report["missing_template_intents"] == [
        "add_stock",
        "edit_order",
        "check_stock",
        "list_orders",
        "list_deliveries",
        "undo_last",
    ]
    assert report["minimum_intent_coverage_gaps"]["train"]["add_stock"] == 299


def test_build_output_is_reproducible_for_fixed_seed(tmp_path: Path) -> None:
    root = tmp_path / "input"
    _write_inputs(root)
    first = tmp_path / "first"
    second = tmp_path / "second"

    build_dataset(root, first, seed=123, seed_train_percent=100)
    build_dataset(root, second, seed=123, seed_train_percent=100)

    for name in ("train.jsonl", "dev.jsonl", "test.jsonl", "data_report.json"):
        assert (first / name).read_bytes() == (second / name).read_bytes()


def test_cross_split_checker_finds_exact_and_near_duplicate_text() -> None:
    report = cross_split_duplicates(
        {
            "train": [{"id": "a", "text": "Add 100 packets of oil!"}],
            "dev": [{"id": "b", "text": "add 100 packets of oil"}],
            "test": [{"id": "c", "text": "Add 100 packet of oil"}],
        }
    )

    assert report["exact"] == [
        {
            "left_split": "train",
            "left_id": "a",
            "right_split": "dev",
            "right_id": "b",
        }
    ]
    assert len(report["near"]) == 2
    assert all(item["left_id"] in {"a", "b"} for item in report["near"])
    assert all(item["right_id"] == "c" for item in report["near"])
