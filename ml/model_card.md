# Model Card — VaniVyappar Intent Parser (v1)

## Purpose
Parse voice transcripts (Hindi / Hinglish / English) into clause intents and
character spans. The model **only parses**. Deterministic backend code resolves
tenant products/customers, numbers, units, dates, stock math, and all writes.

## Formulation
- Split utterances at spoken connectors (`aur`, `and`, `phir`, `then`, `also`,
  `sath hi`, `along with`, comma), preserving character offsets.
- Classify each clause with a char n-gram TF-IDF + logistic-regression model
  exported to ONNX int8 (`model.int8.onnx`).
- Tag BIO spans with a linear-chain CRF trained via `sklearn-crfsuite`; its
  transition and state-feature weights are exported as compact JSON
  (`crf.json`) and decoded by an equivalent NumPy Viterbi at runtime. No
  training-only dependency is needed to serve the artifact.
- Span labels: PRODUCT, CUSTOMER, QTY, UNIT, DATE_EXPR, TIME_EXPR, ORDER_REF,
  EDIT_ACTION, STATUS_FILTER, LOW_FLAG. The model never learns tenant IDs.

## Data
- Deterministic generator: templates × gazetteers × number/unit/date forms ×
  fillers × compound utterances; 165 hand-written seed utterances (train only).
- Every template contributes examples to train/dev/test in a fixed 70/15/15
  ratio; exact texts are deduplicated across splits.
- Golden set: 73 hand-written cases with distinct phrasings. It is written by
  `data.generator` but never loaded by `src.train` or used for threshold/model
  selection; `src.eval` reports it separately, after the held-out metrics.

## Metrics (actual, `artifacts/v1/eval.json`)
| Split | Intent accuracy | Slot span F1 | Calibration error |
|-------|-----------------|--------------|-------------------|
| dev   | 0.9912          | 0.9167       | 0.0478            |
| test  | 0.9982          | 0.9302       | 0.0576            |
| golden (report only) | 0.9125 | 0.8878 | 0.1515 |

- Latency p95: ~8 ms for a 30-word utterance on local CPU (budget 400 ms).
- Artifact size: ~0.64 MB (budget 300 MB).
- Targets (`test` intent accuracy ≥0.95, slot F1 ≥0.90, p95 ≤400 ms, ≤300 MB)
  are met by the shipped baseline.
- Golden accuracy is lower because those phrasings are unseen; it is a
  generalization report, not a tuning signal.

## Artifact
- `ml/artifacts/v1/`: `model.int8.onnx`, `slots.int8.onnx` (auxiliary),
  `labels.json`, `crf.json`, `intent_features/`, `slot_features/`, `meta.json`,
  `eval.json`.
- Train with `python -m src.train`, evaluate with `python -m src.eval` from
  `ml/`. Rebuild data with `python -m data.generator`.

## Planned upgrade (not shipped)
A fine-tuned multilingual encoder (MuRIL / IndicBERT / distilled XLM-R)
exported to ONNX int8 is the documented path for further accuracy gains on
unseen phrasings. It was not implemented: model download/GPU verification was
unavailable locally, and the shipped baseline already meets the v1 budgets.
`src.train` has no `--encoder` flag; no stub or fake encoder path is shipped.

## Limitations
- Hindi/Hinglish/English only.
- Unseen phrasings and very short ambiguous orders can still be misclassified;
  missing/ambiguous fields are surfaced as `needs_check`/`blank` for review and
  are never guessed downstream.
- Confidence thresholds TAU_HIGH=0.90, TAU_LOW=0.60, MARGIN=0.15 are set in
  config from dev-set behavior; no golden-based tuning.

## Feedback
`parse_feedback` stores model output vs user-submitted corrections (collection
only; no automated retraining).
