"""Validation access to the read-only golden evaluation input."""

from __future__ import annotations

import json
from pathlib import Path

from intent_ml.data.validate import ValidationReport, validate_utterance_record


def validate_golden_file(path: Path, report: ValidationReport) -> None:
    """Read and validate golden records only from this evaluation module."""
    if not path.is_file():
        report.add_issue(path, 1, "required read-only golden file is missing")
        return

    report.files_validated += 1
    seen_ids: set[str] = set()
    line_number = 1
    try:
        with path.open(encoding="utf-8") as source:
            for line_number, raw_line in enumerate(source, start=1):
                if not raw_line.strip():
                    continue
                try:
                    row = json.loads(raw_line)
                except json.JSONDecodeError as error:
                    report.add_issue(path, line_number, f"invalid JSON: {error.msg}")
                    continue
                if not isinstance(row, dict):
                    report.add_issue(
                        path, line_number, "each JSONL row must be an object"
                    )
                    continue
                record_id = row.get("id")
                if isinstance(record_id, str):
                    if record_id in seen_ids:
                        report.add_issue(
                            path, line_number, f"duplicate id: {record_id}"
                        )
                        continue
                    seen_ids.add(record_id)
                validate_utterance_record(row, path, line_number, report, "golden")
    except UnicodeDecodeError as error:
        report.add_issue(path, line_number, f"file is not valid UTF-8: {error}")
    except OSError as error:
        report.add_issue(path, 1, f"cannot read golden file: {error}")
