# Model Card — VaniVyappar Intent Parser

## Purpose
Parse voice transcripts (Hindi / Hinglish / English) into structured business
intents (add_stock, create_order, edit_order, check_stock, list_orders,
list_deliveries, undo_last) with tagged spans and field states.

## Formulation
- Segment utterance into clauses; classify each clause's intent.
- Tag spans: PRODUCT, CUSTOMER, QTY, UNIT, DATE_EXPR, TIME_EXPR, ORDER_REF,
  EDIT_ACTION, STATUS_FILTER, LOW_FLAG.
- Numbers, units, dates, entity IDs resolved by deterministic normalizers/resolvers.
- Tenant-agnostic: tags spans, not specific product/customer names.

## Approach
1. Baseline: char n-gram linear classifier + CRF slot tagger.
2. Fine-tuned small open-weights multilingual encoder (MuRIL / IndicBERT v2 /
   distilled multilingual BERT / XLM-R). License must allow commercial use.
3. Export winner to ONNX int8.

## Data
- Synthetic generator: templates × paraphrases × gazetteers × number/unit/date
  expressions × speech-style noise × compound multi-intent utterances.
- Hand-written seed set: >= 150 utterances.
- Split train/dev/test by template family (no leakage).
- Golden test set (>= 60 hand-written cases) never used for training, tuning,
  or model selection.

## Metrics (report actuals)
- Intent accuracy (held-out synthetic >= 95% target)
- Per-slot span F1 (>= 90% target)
- Per-language breakdown
- Calibration error (temperature scaling on dev)
- Latency: CPU-only, p95 <= 400 ms for 30-word utterance on 2 vCPU

## Artifact
- Format: ONNX int8
- Size: <= 300 MB
- Location: ml/artifacts/<version>/ (Git LFS for large artifacts)

## Limitations
- Hindi/Hinglish/English only (no Marathi or other languages in MVP).
- Model only parses; never writes to the database.
- Confidence thresholds TAU_HIGH/TAU_LOW/MARGIN tuned on dev set.

## Feedback
- parse_feedback table stores model output vs user-submitted corrections
  (collection only; no automated retraining).
