# VaniVyappar ML — parse-only inference service

Python 3.11+ project that trains a small local intent parser and serves it over
HTTP. **It only parses**: it splits a transcript into clauses, predicts an intent
per clause, and tags character spans. It never resolves tenant products or
customers, normalizes quantities/units/dates, checks stock, chooses actions, or
writes data. Those decisions live in the MERN backend (`../backend/`). Inference
is entirely local (ONNX int8 on CPU); there is no network call and no external
LLM API or mock/fallback parser.

## Layout

- `data/` — deterministic generators, hand-written seed utterances and the 73-case golden set.
- `src/` — training (`src.train`), offline evaluation (`src.eval`) and the artifact runtime (`src.infer.ArtifactParser`).
- `artifacts/v1/` — trained model (`model.int8.onnx`, `slots.int8.onnx`), labels, CRF weights, features, `meta.json`, `eval.json`.
- `service/` — FastAPI app (`service.app:app`), schemas, config, span-to-field mapping and HTTP tests.
- `requirements.txt` — training dependencies. `requirements-service.txt` — serving + test dependencies.

All commands below run from `ml/`.

## Data generation, training and evaluation

```bash
python -m pip install -r requirements.txt
python -m data.generator       # regenerate data/generated/{train,dev,test,golden,handwritten_seed}.jsonl
python -m src.train            # rebuild artifacts/v1/
python -m src.eval             # write artifacts/v1/eval.json and print the report
```

The generator uses templates × gazetteers × number/unit/date forms × fillers ×
compound utterances, plus 165 hand-written seeds (train only). Splits are
70/15/15 within every template family with exact-text deduplication.

### Golden isolation

The 73 hand-written cases in `data/generated/golden.jsonl` are **never** loaded
by `src.train` and never used for threshold tuning or model selection.
`src.eval` reports golden accuracy separately, *after* the held-out metrics, as
a generalization signal only. `src.train` learns tenant-agnostic span patterns,
not product/customer names.

### Reported metrics (`artifacts/v1/eval.json`)

| Split | Intent accuracy | Slot span F1 | Calibration error |
|-------|-----------------|--------------|-------------------|
| dev   | 0.9912          | 0.9167       | 0.0478            |
| test  | 0.9982          | 0.9302       | 0.0576            |
| golden (report only) | 0.9125 | 0.8878 | 0.1515 |

Latency p95 is ~8 ms for a 30-word utterance on local CPU and artifact size is
~0.64 MB; the v1 budgets (p95 ≤ 400 ms, ≤ 300 MB) are met. See `model_card.md`
for the full model description and limitations.

## Serve

```bash
python -m pip install -r requirements-service.txt
uvicorn service.app:app --host 0.0.0.0 --port 8001
```

Configuration (see `.env.example`):

- `ML_MODEL_DIR` — artifact directory, default `artifacts/v1`. Relative paths
  resolve against the `ml/` root, so the service works from any CWD.
- `ML_PORT` — default `8001` (used by the container; `uvicorn` takes `--port` explicitly).

The artifact is loaded lazily on the first request and cached. If it is missing
or unreadable, every endpoint returns **503** with a clear detail message; the
service never fabricates a parse or falls back to heuristics.

### Docker

Build from the `ml/` directory (the context must include `artifacts/`):

```bash
docker build -f Dockerfile -t vanivyappar-ml .
docker run --rm -p 8001:8001 vanivyappar-ml
```

## HTTP API (docs/API.md)

- `GET /health` → `{"status":"ok","model_version":"v1"}`
- `GET /model/info` → `{"version":"v1","approach":"char-ngram-tfidf-logreg + crf-viterbi","intent_accuracy_test":0.9982,"slot_f1_test":0.9302}`
- `POST /parse` with `{"text":"Rahul bhai ko 2 carton chawal do","language":"hi_en"}` →
  `{"language":"hi_en","intents":[{"type":"create_order","issues":[...],"fields":{...}}]}`

Each field has `{value, state, confidence, candidates, raw_span}`.
`value` is raw span text (or a list/dict of raw spans for composite fields),
never a resolved tenant ID. States are `filled` (deterministic cue),
`needs_check` (spotted, needs review) and `blank` (missing or ambiguous; never
defaulted; candidates carry the alternatives). `issues` are advisory
`missing <field>` notes for the contract's required fields; only the backend
decides whether a parse can form an action.

The span-to-field mapping in `service/fields.py` is the parsing-only portion of
the legacy backend parser. Number parsing, unit canonicalization, date
resolution, stock math and all persistence remain in the backend.

## Tests and checks

```bash
python -m pytest service/test_service.py tests/test_data.py -q
python -m ruff check .
python -m mypy service src
```

The service tests use FastAPI's `TestClient` with the real local artifact and an
empty temporary directory for the 503 case: no network, credentials or golden
data are involved.
