# VyapaarVaani ML

This package owns text-only clause intent and raw-span extraction. It does not
normalize values, resolve entities, access a database, or call external APIs.
The backend owns normalization, entity resolution, persistence, and
elision/carry-over.

## Input validation

From this directory, run:

```sh
make validate-inputs
```

The command validates every supplied JSONL/YAML record, reports diagnostics as
`file:line: reason`, and prints counts and missing categories for intents,
languages, span labels, split groups, and seed/golden minimums. Empty placeholders
are valid but will show incomplete coverage; they do not contain training data.
Every `*.yaml` file in `data/templates/` is validated and included in coverage.
The golden file is opened only through evaluation code and is never used for
training, calibration, or tuning.

Required collaborator-provided files:

```text
data/gazetteers/products.jsonl
data/gazetteers/customers.jsonl
data/gazetteers/honorifics.jsonl
data/gazetteers/units.jsonl
data/banks/qty.jsonl
data/banks/date.jsonl
data/banks/time.jsonl
data/banks/order_ref.jsonl
data/banks/edit_action.jsonl
data/banks/status_filter.jsonl
data/banks/low_flag.jsonl
data/banks/fillers.jsonl
data/banks/misspellings.jsonl
data/banks/connectors.jsonl
data/templates/families.yaml
data/seed/seed.jsonl
data/golden/golden.jsonl
```

Seed and golden records use inline `[[LABEL:text]]` markup. Edit-action spans
use `[[EDIT_ACTION/subtype:text]]`. The validator derives offsets from the
unmarked text; hand-authored offsets are not accepted.

`intent_ml.data.generator.TemplateGenerator` renders a single template pattern
from caller-supplied phrase-bank and gazetteer rows. It chooses edit-action
phrases only from rows matching the template family's subtype, samples repeated
placeholders independently, and requires distinct product entities for repeated
`{PRODUCT}` placeholders. It uses a fixed default seed; callers can provide an
explicit seed for reproducible generation.

Run `make data` to write the derived `train.jsonl`, `dev.jsonl`, `test.jsonl`,
and `data_report.json` under ignored `data/processed/`. Template families are
assigned with a stable SHA-256 80/10/10 split, and only gazetteer entities whose
declared group matches that split are selected. Compound samples join adjacent
clauses with a same-language connector and recompute every clause/span offset.
Seed IDs are deterministically hash-selected into train only; malformed seed
records are reported and skipped, not repaired. Golden is not opened by the
builder; `intent_ml.eval.leakage` is a separate read-only evaluation check.
The report includes coverage, class balance, skipped records, generation gaps,
and cross-split duplicate/near-duplicate findings.

Install the CRF baseline extra with `python3 -m pip install -e '.[baseline]'`,
then run `make train-baseline` to fit the char TF-IDF (1-5 grams) linear intent
classifier and CRF span tagger from `data/processed/train.jsonl` and evaluate on
`data/processed/dev.jsonl`. The rule segmenter uses the supplied connector
phrase bank. The command writes ignored model artifacts and a dev-only metrics
report under `artifacts/baseline/`; it does not open the test or golden files.
The CRF dependency is isolated in the optional `baseline` extra. Run unit and
contract tests with `make test`. `train`, `calibrate`, `export`, and `eval`
remain reserved for later phases.
