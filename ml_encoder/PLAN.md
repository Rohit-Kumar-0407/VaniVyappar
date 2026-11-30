# VyapaarVaani ML Workstream Plan

## Mission and boundaries

Build a reproducible, CPU-deployable, text-only clause-intent and raw-span
extractor for Indian wholesale business commands. The ML package returns raw
text spans and confidence scores. It does not normalize quantities, units,
dates, or times; resolve entity IDs; access a database; or implement backend
carry-over/elision behavior. The backend owns those responsibilities. The
Android app and backend are separate workstreams.

Supported language labels are Hindi (`hi`), English (`en`), Hinglish
(`hinglish`), and mixed/code-switched input (`mixed`). The model is
tenant-agnostic: no tenant-specific training,
inference context, or data access.

## Architecture

1. A versioned label schema defines clause intents, span labels, edit-action
   values, and supported language codes.
2. Annotated text is represented with character offsets and BIO tags. Data
   tooling validates annotations and prevents train/evaluation leakage.
3. A clause-intent classifier and span tagger share a multilingual text
   encoder in the production model. A lightweight character n-gram plus CRF
   baseline provides a measurable reference.
4. Calibration is evaluated separately from extraction quality. The serving
   contract returns raw clauses and spans with confidences and model version.
5. Export produces a CPU-oriented ONNX artifact, including an int8 candidate
   whose quality and latency must be measured against the non-quantized model.
6. Synthetic, held-out golden, and parser/integration evaluations remain
   separate. No model or dataset is distributed until its license and
   commercial-use suitability are documented.

## Folder structure

```text
ml/
  PLAN.md
  ASSUMPTIONS.md
  README.md
  Makefile
  pyproject.toml
  data/
    gazetteers/           # collaborator-provided entities and language variants
    banks/                # collaborator-provided phrase banks
    templates/            # collaborator-provided template families
    seed/                 # collaborator-authored seed set
    golden/               # read-only collaborator-authored evaluation set
    external/             # user-approved data only; gitignored
    processed/            # generated datasets; gitignored
  src/intent_ml/
    __init__.py
    contract.py
    schema.py             # intents, span labels, BIO utilities
    labels.py             # internal label constants
    bio.py                # BIO implementation
    markup.py
    parser.py             # planned raw ONNX inference adapter (M8)
    data/                 # input validators, loaders, split/leakage checks
    features/             # baseline feature extraction
    models/               # baseline and encoder model definitions
    training/             # deterministic training entry points
    eval/                 # metrics, calibration, golden evaluation
    export/                # ONNX export and CPU benchmarks
    integration/           # parser-contract fixtures, no backend ownership
  tests/
    test_bio.py
    test_contract.py
    test_markup.py
    test_validate_inputs.py
  configs/                 # reviewed, versioned experiment settings
  artifacts/               # local/generated outputs; never commit by default
  docs/                    # model card and evaluation reports
```

The M1 package establishes the importable core and its tests. Later directories
are planned and should be introduced only with their corresponding phase.

## Phase checklist

- [x] **M1 — Contracts and packaging:** Python package metadata, Makefile
  targets, label schema, offset-preserving BIO helpers, Pydantic v2 raw output
  contracts, `RawTagger` protocol, and focused round-trip/contract tests.
- [x] **C1 — Markup and input validation:** strict marked-span parsing,
  validators for user-provided data formats, and coverage/missing-category
  reporting. No dataset generation until user inputs are in place.
- [x] **M2 — Data and leakage controls:** generate only from
  collaborator-provided inputs; never author or repair seed/golden files;
  document generation rules; emit deterministic train/dev/test JSONL with
  template-family and gazetteer-group isolation, ID-hash train-only seed
  selection, compound clauses, exact offset checks, class/coverage reporting,
  and cross-split duplicate checks. Golden remains read-only and outside data
  generation; separate evaluation leakage helper is provided. One malformed
  supplied seed record is reported and skipped. No external dataset used.
- [x] **M3 — Reproducible baseline:** implemented a deterministic char TF-IDF
  (1-5 gram) linear intent baseline, linear-chain CRF span tagger, and
  connector/punctuation clause segmenter. Training uses train only; metrics
  use dev only. See the C3 baseline report for metrics and known synthetic-data
  limitations.
- [ ] **M4 — Multilingual multi-task model:** choose an open multilingual
  encoder only after explicit approval of the model and its commercial-use
  license; fine-tune shared representations for intent and span extraction;
  compare against M3 without introducing tenant data.
- [ ] **M5 — Confidence calibration:** measure calibration by intent, span
  label, and language; select and document thresholds using held-out data;
  preserve raw extraction behavior (no normalization or entity resolution).
- [ ] **M6 — CPU export and latency:** export ONNX, evaluate int8 quantization
  against the reference model, measure CPU latency/memory on the target
  environment, and record any quality trade-offs. No GPU toolchain.
- [ ] **M7 — Independent evaluation and model card:** evaluate on separate
  synthetic and golden sets, document per-language and per-label results,
  limitations, data provenance, artifact/model licenses, intended use, and
  risks.
- [ ] **M8 — Parser/integration tests:** verify raw contract compatibility,
  offset fidelity, malformed-output handling, and handoff boundaries using
  fixtures. Do not implement backend normalization, entity resolution,
  persistence, or carry-over.

## Risks and controls

| Risk | Control |
| --- | --- |
| Training/evaluation leakage from repeated templates or paraphrases | Split by source/template family; deduplicate before splitting; report leakage checks. |
| Synthetic data creates unrealistic language or inflated metrics | Keep synthetic evaluation separate from a held-out golden set; document generation limits and review examples. |
| Model/dataset license is unsuitable for commercial use | Obtain explicit approval before downloads; verify and record licenses before training or distribution. |
| Hidden normalization or entity resolution crosses the ML boundary | Keep the serving contract raw and test exact source text/offset preservation; backend retains all resolution and carry-over logic. |
| Multilingual and code-switched performance varies | Report metrics by supported language and label; retain language-specific error analysis and thresholds. |
| Quantization degrades extraction quality or fails CPU targets | Compare int8 and non-quantized outputs, quality, latency, and memory before choosing an artifact. |
| Dependency or hardware requirements become heavy | Keep M1 lightweight, avoid model downloads and GPU dependencies, and seek approval before heavy installs. |
| Reproducibility varies across runs | Fix seeds, version configs and data, record package/runtime versions, and retain evaluation artifacts outside source control by default. |
| Confidence is mistaken for business certainty | Calibrate and document confidence; downstream policy and business actions remain outside the ML package. |
