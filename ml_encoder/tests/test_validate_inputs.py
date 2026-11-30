import json
from collections.abc import Mapping, Sequence
from pathlib import Path

import pytest
import yaml

from intent_ml.data.validate import validate_inputs


def _write_jsonl(path: Path, rows: Sequence[Mapping[str, object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )


def _make_valid_inputs(root: Path) -> None:
    gazetteer = {
        "canonical": "product",
        "variants": ["product"],
        "script_variants": {"hi": [], "hinglish": [], "en": []},
        "group": "train",
        "ambiguous_with": [],
    }
    _write_jsonl(root / "gazetteers/products.jsonl", [gazetteer])
    customer = {**gazetteer, "canonical": "customer", "variants": ["customer"]}
    _write_jsonl(root / "gazetteers/customers.jsonl", [customer])
    _write_jsonl(
        root / "gazetteers/honorifics.jsonl",
        [{"text": "ji", "script": "hi", "kind": "honorific"}],
    )
    _write_jsonl(
        root / "gazetteers/units.jsonl",
        [{"text": "kg", "script": "en", "kind": "unit"}],
    )

    bank_names = (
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
    )
    for name in bank_names:
        if name == "misspellings":
            row = {"canonical": "word", "variants": ["word-variant"]}
        else:
            row = {"text": "term", "lang": "mixed"}
            if name == "edit_action":
                row["subtype"] = "add_item"
        _write_jsonl(root / f"banks/{name}.jsonl", [row])

    template = (
        "- family: family-001\n"
        "  intent: create_order\n"
        "  lang: mixed\n"
        "  patterns: [\"create {QTY} {UNIT} {PRODUCT}\"]\n"
    )
    template_path = root / "templates/families.yaml"
    template_path.parent.mkdir(parents=True, exist_ok=True)
    template_path.write_text(template, encoding="utf-8")

    utterance = {
        "id": "test-record",
        "lang": "mixed",
        "clauses": [
            {
                "intent": "create_order",
                "marked": "order [[QTY:2]] [[UNIT:kg]] [[PRODUCT:rice]]",
            }
        ],
    }
    _write_jsonl(root / "seed/seed.jsonl", [utterance])
    _write_jsonl(
        root / "golden/golden.jsonl",
        [{**utterance, "id": "golden-test-record"}],
    )


def test_validate_inputs_accepts_each_input_format_and_reports_coverage(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)

    report = validate_inputs(tmp_path)

    assert report.valid
    assert report.coverage.intents["create_order"] == 3
    assert report.coverage.languages["mixed"] >= 4
    assert report.coverage.labels["QTY"] == 4
    assert report.coverage.groups["train"] == 2
    assert report.coverage.records["seed"] == 1
    assert report.coverage.records["golden"] == 1
    assert report.files_validated == 17


def test_validate_inputs_reports_file_line_and_reason_for_invalid_rows(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)
    products = tmp_path / "gazetteers/products.jsonl"
    products.write_text(
        "\n"
        + json.dumps(
            {
                "canonical": "product",
                "variants": ["product"],
                "script_variants": {"hi": [], "hinglish": [], "en": []},
                "group": "unknown",
                "ambiguous_with": [],
            }
        )
        + "\n",
        encoding="utf-8",
    )
    (tmp_path / "banks/edit_action.jsonl").write_text(
        json.dumps({"text": "edit", "lang": "en", "subtype": "unknown"}) + "\n",
        encoding="utf-8",
    )

    report = validate_inputs(tmp_path)

    assert not report.valid
    assert any(
        issue.file.endswith("gazetteers/products.jsonl")
        and issue.line == 2
        and "group must be one of" in issue.reason
        for issue in report.issues
    )
    assert any(
        issue.file.endswith("banks/edit_action.jsonl")
        and issue.line == 1
        and "subtype is missing or invalid" in issue.reason
        for issue in report.issues
    )


def test_template_validation_reports_unknown_placeholders_with_source_location(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)
    template = tmp_path / "templates/families.yaml"
    template.write_text(
        "- family: family-001\n"
        "  intent: create_order\n"
        "  lang: en\n"
        "  patterns: [\"create {UNKNOWN}\"]\n",
        encoding="utf-8",
    )

    report = validate_inputs(tmp_path)

    assert any(
        issue.file.endswith("templates/families.yaml")
        and issue.line == 1
        and "unknown pattern placeholder" in issue.reason
        for issue in report.issues
    )


def test_template_validation_accepts_any_yaml_filename(tmp_path: Path) -> None:
    _make_valid_inputs(tmp_path)
    template = tmp_path / "templates/families.yaml"
    template.rename(tmp_path / "templates/wholesale_orders.yaml")

    report = validate_inputs(tmp_path)

    assert report.valid
    assert report.coverage.intents["create_order"] == 3


def test_template_validation_accepts_edit_order_subtype_and_literal_pattern(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)
    template = tmp_path / "templates/edit.yaml"
    template.write_text(
        yaml.safe_dump(
            [
                {
                    "family": "edit-family",
                    "intent": "edit_order",
                    "subtype": "cancel",
                    "lang": "en",
                    "patterns": ["Cancel the existing order"],
                }
            ]
        ),
        encoding="utf-8",
    )

    report = validate_inputs(tmp_path)

    assert report.valid


@pytest.mark.parametrize(
    ("intent", "subtype", "error"),
    [
        ("edit_order", None, "require a valid subtype"),
        ("edit_order", "invalid_action", "require a valid subtype"),
        ("create_order", "cancel", "only allowed for edit_order"),
    ],
)
def test_template_validation_enforces_subtype_by_intent(
    tmp_path: Path, intent: str, subtype: str | None, error: str
) -> None:
    _make_valid_inputs(tmp_path)
    family: dict[str, object] = {
        "family": "subtype-test",
        "intent": intent,
        "lang": "en",
        "patterns": ["A literal-only template."],
    }
    if subtype is not None:
        family["subtype"] = subtype
    (tmp_path / "templates/families.yaml").write_text(
        yaml.safe_dump([family]), encoding="utf-8"
    )

    report = validate_inputs(tmp_path)

    assert any(error in issue.reason for issue in report.issues)


def test_template_validation_forbids_null_subtype_on_non_edit_intent(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)
    template = tmp_path / "templates/families.yaml"
    template.write_text(
        yaml.safe_dump(
            [
                {
                    "family": "non-edit-with-null-subtype",
                    "intent": "create_order",
                    "subtype": None,
                    "lang": "en",
                    "patterns": ["A literal-only template."],
                }
            ]
        ),
        encoding="utf-8",
    )

    report = validate_inputs(tmp_path)

    assert any(
        "subtype is only allowed for edit_order" in issue.reason
        for issue in report.issues
    )


def test_utterance_validation_rejects_handwritten_character_offsets(
    tmp_path: Path,
) -> None:
    _make_valid_inputs(tmp_path)
    seed_path = tmp_path / "seed/seed.jsonl"
    record = json.loads(seed_path.read_text(encoding="utf-8"))
    record["clauses"][0]["spans"] = []
    _write_jsonl(seed_path, [record])

    report = validate_inputs(tmp_path)

    assert any("unexpected field(s): spans" in issue.reason for issue in report.issues)


def test_seed_and_golden_accept_optional_string_metadata(tmp_path: Path) -> None:
    _make_valid_inputs(tmp_path)
    seed_path = tmp_path / "seed/seed.jsonl"
    seed = json.loads(seed_path.read_text(encoding="utf-8"))
    seed["category"] = "routine"
    _write_jsonl(seed_path, [seed])

    golden_path = tmp_path / "golden/golden.jsonl"
    golden = json.loads(golden_path.read_text(encoding="utf-8"))
    golden["notes"] = "Check expected raw extraction."
    _write_jsonl(golden_path, [golden])

    report = validate_inputs(tmp_path)

    assert report.valid
    assert report.coverage.records["seed"] == 1
    assert report.coverage.records["golden"] == 1


def test_seed_and_golden_metadata_fields_must_be_strings(tmp_path: Path) -> None:
    _make_valid_inputs(tmp_path)
    seed_path = tmp_path / "seed/seed.jsonl"
    seed = json.loads(seed_path.read_text(encoding="utf-8"))
    seed["notes"] = ["not", "a", "string"]
    _write_jsonl(seed_path, [seed])

    golden_path = tmp_path / "golden/golden.jsonl"
    golden = json.loads(golden_path.read_text(encoding="utf-8"))
    golden["category"] = None
    _write_jsonl(golden_path, [golden])

    report = validate_inputs(tmp_path)

    assert any(
        issue.file.endswith("seed/seed.jsonl")
        and "notes must be a string" in issue.reason
        for issue in report.issues
    )
    assert any(
        issue.file.endswith("golden/golden.jsonl")
        and "category must be a string" in issue.reason
        for issue in report.issues
    )


def test_empty_placeholders_produce_missing_coverage_without_errors(
    tmp_path: Path,
) -> None:
    _make_empty_inputs(tmp_path)

    report = validate_inputs(tmp_path)

    assert report.valid
    missing = report.coverage.missing_categories()
    assert missing["intents"]
    assert missing["languages"]
    assert missing["labels"]
    assert missing["groups"] == ["train", "dev", "test"]
    assert missing["record_minimums"] == ["seed (0/150)", "golden (0/60)"]


def _make_empty_inputs(root: Path) -> None:
    jsonl_paths = [
        "gazetteers/products.jsonl",
        "gazetteers/customers.jsonl",
        "gazetteers/honorifics.jsonl",
        "gazetteers/units.jsonl",
        "banks/qty.jsonl",
        "banks/date.jsonl",
        "banks/time.jsonl",
        "banks/order_ref.jsonl",
        "banks/edit_action.jsonl",
        "banks/status_filter.jsonl",
        "banks/low_flag.jsonl",
        "banks/fillers.jsonl",
        "banks/misspellings.jsonl",
        "banks/connectors.jsonl",
        "seed/seed.jsonl",
        "golden/golden.jsonl",
    ]
    for relative_path in jsonl_paths:
        path = root / relative_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("", encoding="utf-8")
    template_path = root / "templates/families.yaml"
    template_path.parent.mkdir(parents=True, exist_ok=True)
    template_path.write_text("", encoding="utf-8")
