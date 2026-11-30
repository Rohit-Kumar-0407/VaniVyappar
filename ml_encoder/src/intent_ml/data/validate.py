"""Validate user-provided ML inputs and summarize label/split coverage."""

from __future__ import annotations

import json
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, TypeGuard

import yaml
from yaml.nodes import SequenceNode

from intent_ml.labels import EDIT_ACTION_VALUES, INTENTS, LANGUAGES, SPAN_LABELS
from intent_ml.markup import MarkupError, parse_markup

GROUPS = ("train", "dev", "test")
SCRIPTS = ("hi", "hinglish", "en")
TEMPLATE_PLACEHOLDERS = frozenset(SPAN_LABELS)
BANK_SPAN_LABELS = {
    "qty": "QTY",
    "date": "DATE_EXPR",
    "time": "TIME_EXPR",
    "order_ref": "ORDER_REF",
    "edit_action": "EDIT_ACTION",
    "status_filter": "STATUS_FILTER",
    "low_flag": "LOW_FLAG",
}
BANK_FILES = (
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


@dataclass(frozen=True)
class ValidationIssue:
    file: str
    line: int
    reason: str


@dataclass
class Coverage:
    intents: Counter[str] = field(default_factory=Counter)
    languages: Counter[str] = field(default_factory=Counter)
    labels: Counter[str] = field(default_factory=Counter)
    groups: Counter[str] = field(default_factory=Counter)
    records: Counter[str] = field(default_factory=Counter)

    def missing_categories(self) -> dict[str, list[str]]:
        minimums: list[str] = []
        if self.records["seed"] < 150:
            minimums.append(f"seed ({self.records['seed']}/150)")
        if self.records["golden"] < 60:
            minimums.append(f"golden ({self.records['golden']}/60)")
        return {
            "intents": [value for value in INTENTS if not self.intents[value]],
            "languages": [value for value in LANGUAGES if not self.languages[value]],
            "labels": [value for value in SPAN_LABELS if not self.labels[value]],
            "groups": [value for value in GROUPS if not self.groups[value]],
            "record_minimums": minimums,
        }


@dataclass
class ValidationReport:
    issues: list[ValidationIssue] = field(default_factory=list)
    coverage: Coverage = field(default_factory=Coverage)
    files_validated: int = 0

    @property
    def valid(self) -> bool:
        return not self.issues

    def add_issue(self, file: Path, line: int, reason: str) -> None:
        self.issues.append(ValidationIssue(str(file), line, reason))


def _read_jsonl(
    path: Path, report: ValidationReport
) -> list[tuple[int, dict[str, Any]]]:
    if not path.is_file():
        report.add_issue(path, 1, "required input file is missing")
        return []

    report.files_validated += 1
    rows: list[tuple[int, dict[str, Any]]] = []
    line_number = 1
    try:
        with path.open(encoding="utf-8") as source:
            for line_number, raw_line in enumerate(source, start=1):
                if not raw_line.strip():
                    continue
                try:
                    value = json.loads(raw_line)
                except json.JSONDecodeError as error:
                    report.add_issue(path, line_number, f"invalid JSON: {error.msg}")
                    continue
                if not isinstance(value, dict):
                    report.add_issue(
                        path, line_number, "each JSONL row must be an object"
                    )
                    continue
                rows.append((line_number, value))
    except UnicodeDecodeError as error:
        report.add_issue(path, line_number, f"file is not valid UTF-8: {error}")
    except OSError as error:
        report.add_issue(path, 1, f"cannot read input file: {error}")
    return rows


def _nonempty_string(value: object) -> TypeGuard[str]:
    return isinstance(value, str) and bool(value.strip())


def _string_list(value: object, *, nonempty: bool = True) -> TypeGuard[list[str]]:
    if not isinstance(value, list):
        return False
    if nonempty and not value:
        return False
    return all(_nonempty_string(item) for item in value)


def _validate_gazetteer(
    path: Path, report: ValidationReport, entity_type: str
) -> None:
    for line, row in _read_jsonl(path, report):
        required = (
            "canonical",
            "variants",
            "script_variants",
            "group",
            "ambiguous_with",
        )
        unexpected = sorted(set(row) - set(required))
        if unexpected:
            report.add_issue(
                path, line, f"unexpected field(s): {', '.join(unexpected)}"
            )
            continue
        missing = [key for key in required if key not in row]
        if missing:
            report.add_issue(
                path, line, f"missing required field(s): {', '.join(missing)}"
            )
            continue
        if not _nonempty_string(row["canonical"]):
            report.add_issue(path, line, "canonical must be a non-empty string")
            continue
        if not _string_list(row["variants"]):
            report.add_issue(path, line, "variants must be a non-empty list of strings")
            continue
        variants = row["script_variants"]
        if not isinstance(variants, dict):
            report.add_issue(path, line, "script_variants must be an object")
            continue
        if set(variants) != set(SCRIPTS):
            report.add_issue(
                path,
                line,
                f"script_variants must contain exactly: {', '.join(SCRIPTS)}",
            )
            continue
        invalid_script = next(
            (
                script
                for script in SCRIPTS
                if not _string_list(variants[script], nonempty=False)
            ),
            None,
        )
        if invalid_script:
            report.add_issue(
                path,
                line,
                f"script_variants.{invalid_script} must be a list of strings",
            )
            continue
        group = row["group"]
        if not isinstance(group, str) or group not in GROUPS:
            report.add_issue(path, line, f"group must be one of: {', '.join(GROUPS)}")
            continue
        if not _string_list(row["ambiguous_with"], nonempty=False):
            report.add_issue(path, line, "ambiguous_with must be a list of strings")
            continue
        report.coverage.groups[group] += 1
        if entity_type == "products":
            report.coverage.labels["PRODUCT"] += 1
        elif entity_type == "customers":
            report.coverage.labels["CUSTOMER"] += 1


def _validate_script_entries(
    path: Path, report: ValidationReport, expected_kind: str
) -> None:
    for line, row in _read_jsonl(path, report):
        unexpected = sorted(set(row) - {"text", "script", "kind"})
        if unexpected:
            report.add_issue(
                path, line, f"unexpected field(s): {', '.join(unexpected)}"
            )
            continue
        if not _nonempty_string(row.get("text")):
            report.add_issue(path, line, "text must be a non-empty string")
            continue
        script = row.get("script")
        if not isinstance(script, str) or script not in SCRIPTS:
            report.add_issue(path, line, f"script must be one of: {', '.join(SCRIPTS)}")
            continue
        if row.get("kind") != expected_kind:
            report.add_issue(path, line, f"kind must be {expected_kind!r}")
            continue
        report.coverage.languages[row["script"]] += 1
        if expected_kind == "unit":
            report.coverage.labels["UNIT"] += 1


def _validate_bank(path: Path, report: ValidationReport, name: str) -> None:
    for line, row in _read_jsonl(path, report):
        allowed_fields = (
            {"canonical", "variants"}
            if name == "misspellings"
            else {"text", "lang", "note"}
            | ({"subtype"} if name == "edit_action" else set())
        )
        unexpected = sorted(set(row) - allowed_fields)
        if unexpected:
            report.add_issue(
                path, line, f"unexpected field(s): {', '.join(unexpected)}"
            )
            continue
        if name == "misspellings":
            if not _nonempty_string(row.get("canonical")):
                report.add_issue(path, line, "canonical must be a non-empty string")
                continue
            if not _string_list(row.get("variants")):
                report.add_issue(
                    path, line, "variants must be a non-empty list of strings"
                )
            continue

        if not _nonempty_string(row.get("text")):
            report.add_issue(path, line, "text must be a non-empty string")
            continue
        language = row.get("lang")
        if not isinstance(language, str) or language not in LANGUAGES:
            report.add_issue(path, line, f"lang must be one of: {', '.join(LANGUAGES)}")
            continue
        if "note" in row and not isinstance(row["note"], str):
            report.add_issue(path, line, "note must be a string when provided")
            continue
        if name == "edit_action" and row.get("subtype") not in {
            "add_item",
            "remove_item",
            "set_quantity",
            "reschedule",
            "cancel",
        }:
            report.add_issue(path, line, "edit_action subtype is missing or invalid")
            continue
        report.coverage.languages[language] += 1
        label = BANK_SPAN_LABELS.get(name)
        if label:
            report.coverage.labels[label] += 1


def validate_utterance_record(
    row: dict[str, Any], path: Path, line: int, report: ValidationReport, source: str
) -> bool:
    """Validate a seed/golden utterance record and add its coverage."""
    valid = True
    allowed_fields = {"id", "lang", "clauses", "category", "notes"}
    unexpected = set(row) - allowed_fields
    if unexpected:
        report.add_issue(
            path,
            line,
            f"unexpected utterance field(s): {', '.join(sorted(unexpected))}",
        )
        valid = False
    for metadata_field in ("category", "notes"):
        if metadata_field in row and not isinstance(row[metadata_field], str):
            report.add_issue(
                path, line, f"{metadata_field} must be a string when provided"
            )
            valid = False
    if not _nonempty_string(row.get("id")):
        report.add_issue(path, line, "id must be a non-empty string")
        valid = False
    language_value = row.get("lang")
    language = (
        language_value
        if isinstance(language_value, str) and language_value in LANGUAGES
        else None
    )
    if language is None:
        report.add_issue(path, line, f"lang must be one of: {', '.join(LANGUAGES)}")
        valid = False

    clauses = row.get("clauses")
    if not isinstance(clauses, list) or not clauses:
        report.add_issue(path, line, "clauses must be a non-empty list")
        return False

    row_valid = True
    intents: list[str] = []
    labels: list[str] = []
    for clause_index, clause in enumerate(clauses, start=1):
        if not isinstance(clause, dict):
            report.add_issue(path, line, f"clause {clause_index} must be an object")
            row_valid = False
            continue
        unexpected_clause_fields = set(clause) - {"intent", "marked"}
        if unexpected_clause_fields:
            report.add_issue(
                path,
                line,
                f"clause {clause_index} has unexpected field(s): "
                f"{', '.join(sorted(unexpected_clause_fields))}",
            )
            row_valid = False
        intent = clause.get("intent")
        if not isinstance(intent, str) or intent not in INTENTS:
            report.add_issue(
                path,
                line,
                f"clause {clause_index} intent must be one of: {', '.join(INTENTS)}",
            )
            row_valid = False
        else:
            intents.append(intent)
        marked = clause.get("marked")
        if not _nonempty_string(marked):
            report.add_issue(
                path, line, f"clause {clause_index} marked must be a non-empty string"
            )
            row_valid = False
            continue
        try:
            parsed = parse_markup(marked)
        except MarkupError as error:
            report.add_issue(path, line, f"clause {clause_index}: {error}")
            row_valid = False
            continue
        labels.extend(span.label for span in parsed.spans)

    if valid and row_valid and language is not None:
        report.coverage.intents.update(intents)
        report.coverage.labels.update(labels)
        report.coverage.languages[language] += 1
        report.coverage.records[source] += 1
        return True
    return False


def _validate_utterance_file(path: Path, report: ValidationReport) -> None:
    seen_ids: set[str] = set()
    for line, row in _read_jsonl(path, report):
        record_id = row.get("id")
        if isinstance(record_id, str):
            if record_id in seen_ids:
                report.add_issue(path, line, f"duplicate id: {record_id}")
                continue
            seen_ids.add(record_id)
        validate_utterance_record(row, path, line, report, "seed")


def _yaml_line(node: object, index: int) -> int:
    if isinstance(node, SequenceNode) and index < len(node.value):
        return node.value[index].start_mark.line + 1
    return 1


def _validate_template_file(
    path: Path, report: ValidationReport, seen_families: set[str]
) -> None:
    if not path.is_file():
        report.add_issue(path, 1, "template file is missing")
        return
    report.files_validated += 1
    try:
        source = path.read_text(encoding="utf-8")
        data = yaml.safe_load(source)
        root_node = yaml.compose(source)
    except yaml.YAMLError as error:
        mark = error.problem_mark if isinstance(error, yaml.MarkedYAMLError) else None
        line = mark.line + 1 if mark is not None else 1
        report.add_issue(path, line, f"invalid YAML: {error}")
        return
    except (OSError, UnicodeDecodeError) as error:
        report.add_issue(path, 1, f"cannot read template file: {error}")
        return
    if data is None:
        return
    if not isinstance(data, list):
        report.add_issue(path, 1, "template file must contain a list of families")
        return

    for index, family in enumerate(data):
        line = _yaml_line(root_node, index)
        if not isinstance(family, dict):
            report.add_issue(path, line, "each template family must be an object")
            continue
        unexpected = sorted(
            set(family) - {"family", "intent", "subtype", "lang", "patterns"}
        )
        if unexpected:
            report.add_issue(
                path, line, f"unexpected field(s): {', '.join(unexpected)}"
            )
            continue
        family_name = family.get("family")
        if not _nonempty_string(family_name):
            report.add_issue(path, line, "family must be a non-empty string")
            continue
        if family_name in seen_families:
            report.add_issue(path, line, f"duplicate family: {family_name}")
            continue
        seen_families.add(family_name)

        valid = True
        raw_intent = family.get("intent")
        intent = (
            raw_intent
            if isinstance(raw_intent, str) and raw_intent in INTENTS
            else None
        )
        if intent is None:
            report.add_issue(path, line, f"intent must be one of: {', '.join(INTENTS)}")
            valid = False
        subtype = family.get("subtype")
        if intent == "edit_order":
            if not isinstance(subtype, str) or subtype not in EDIT_ACTION_VALUES:
                report.add_issue(
                    path,
                    line,
                    "edit_order families require a valid subtype: "
                    f"{', '.join(EDIT_ACTION_VALUES)}",
                )
                valid = False
        elif "subtype" in family:
            report.add_issue(path, line, "subtype is only allowed for edit_order")
            valid = False
        raw_language = family.get("lang")
        language = (
            raw_language
            if isinstance(raw_language, str) and raw_language in LANGUAGES
            else None
        )
        if language is None:
            report.add_issue(path, line, f"lang must be one of: {', '.join(LANGUAGES)}")
            valid = False
        raw_patterns = family.get("patterns")
        patterns = raw_patterns if _string_list(raw_patterns) else None
        if patterns is None:
            report.add_issue(path, line, "patterns must be a non-empty list of strings")
            valid = False
        if not valid or intent is None or language is None or patterns is None:
            continue

        report.coverage.intents[intent] += len(patterns)
        report.coverage.languages[language] += len(patterns)
        for pattern in patterns:
            placeholders = re.findall(r"\{([^{}]+)\}", pattern)
            malformed = re.sub(r"\{[^{}]+\}", "", pattern)
            if "{" in malformed or "}" in malformed:
                report.add_issue(
                    path, line, "pattern contains an unmatched placeholder brace"
                )
            for placeholder in placeholders:
                if placeholder not in TEMPLATE_PLACEHOLDERS:
                    report.add_issue(
                        path, line, f"unknown pattern placeholder: {{{placeholder}}}"
                    )
                else:
                    report.coverage.labels[placeholder] += 1


def validate_inputs(
    root: Path = Path("data"),
    *,
    include_seed: bool = True,
    include_golden: bool = True,
) -> ValidationReport:
    """Validate configured user inputs, optionally excluding training/eval data."""
    report = ValidationReport()
    for name in ("products", "customers"):
        _validate_gazetteer(root / "gazetteers" / f"{name}.jsonl", report, name)
    _validate_script_entries(
        root / "gazetteers" / "honorifics.jsonl", report, "honorific"
    )
    _validate_script_entries(root / "gazetteers" / "units.jsonl", report, "unit")

    for name in BANK_FILES:
        _validate_bank(root / "banks" / f"{name}.jsonl", report, name)

    template_files = sorted((root / "templates").glob("*.yaml"))
    if not template_files:
        report.add_issue(
            root / "templates" / "*.yaml",
            1,
            "at least one template YAML file is required",
        )
    seen_families: set[str] = set()
    for path in template_files:
        _validate_template_file(path, report, seen_families)

    if include_seed:
        _validate_utterance_file(root / "seed" / "seed.jsonl", report)
    if include_golden:
        from intent_ml.eval.golden import validate_golden_file

        validate_golden_file(root / "golden" / "golden.jsonl", report)
    return report


def print_report(report: ValidationReport) -> None:
    for issue in report.issues:
        print(f"{issue.file}:{issue.line}: {issue.reason}")

    coverage = report.coverage
    print(f"Files validated: {report.files_validated}")
    for title, expected, actual in (
        ("intents", INTENTS, coverage.intents),
        ("languages", LANGUAGES, coverage.languages),
        ("labels", SPAN_LABELS, coverage.labels),
        ("groups", GROUPS, coverage.groups),
    ):
        counts = ", ".join(f"{key}={actual[key]}" for key in expected)
        print(f"{title}: {counts}")
    print(
        f"records: seed={coverage.records['seed']}, "
        f"golden={coverage.records['golden']}"
    )

    missing = coverage.missing_categories()
    incomplete = False
    for category, values in missing.items():
        if values:
            incomplete = True
            print(f"missing {category}: {', '.join(values)}")
    if report.valid and incomplete:
        print("Input schemas are valid; coverage is incomplete as listed.")
    elif report.valid:
        print("Input schema validation passed with complete coverage.")
    else:
        print(f"Input schema validation failed with {len(report.issues)} error(s).")


def main() -> int:
    report = validate_inputs()
    print_report(report)
    return 0 if report.valid else 1


if __name__ == "__main__":
    raise SystemExit(main())
