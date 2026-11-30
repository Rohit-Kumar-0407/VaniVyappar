# VaniVyappar — Voice-First Business Operations Assistant

MVP of a voice-first operations assistant for a small grocery wholesaler
(Hindi / Hinglish / English). Speak an order, stock update, or delivery
status; review the parsed result visually; tap to commit; undo when needed.

> **Status:** the repo is being restructured into three independent projects
> using the MERN stack plus a small Python ML service. The earlier
> FastAPI/SQLAlchemy + Expo prototype is preserved in git history but is
> superseded by the architecture below.

## Projects

| Directory | Stack | Port | Responsibility |
|-----------|-------|------|----------------|
| [`ml/`](ml/README.md) | Python, scikit-learn + CRF, ONNX int8, FastAPI | 8001 | **Parse only** — clause intents + character spans |
| [`backend/`](backend/README.md) | Node.js, Express, MongoDB, TypeScript/JS | 8000 | Auth, Deepgram STT, deterministic resolution, drafts, commits, undo, audit, read APIs |
| [`frontend/`](frontend/README.md) | React 18, TypeScript, Vite | 8080 (nginx) | Web UI; Flutter wrapper planned later |

The browser **never** calls the ML service directly. All cross-project
communication goes through the contract in [`docs/API.md`](docs/API.md).

## Non-negotiables

1. The model only parses. All validation, normalization, entity matching,
   stock math, and writes are deterministic backend code.
2. Never guess. Missing or ambiguous fields surface as `blank`/`needs_check`
   with candidates — no defaults, no clarification dialogue.
3. Tap-only confirmation (except eligible Short-mode auto-confirm).
4. Review before commit; undo after commit; full audit trail.
5. Voice in, visual out — no spoken replies or voice confirmation.
6. One implementation per interface: Deepgram STT only, local ONNX parser
   only, no external LLM API, no mock parser.
7. Decimal arithmetic only (`decimal.js`), never floating-point money.
8. Every query is tenant-scoped by `businessId`.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the request flow and
[`ASSUMPTIONS.md`](ASSUMPTIONS.md) for recorded decisions and limitations.

## Quick start

Requires Docker Desktop and a Deepgram API key.

```bash
cp .env.example .env        # fill in DEEPGRAM_API_KEY and JWT_SECRET
make up                     # Mongo + ML + backend + frontend
```

- Web app: http://localhost:8080
- Backend API: http://localhost:8000/api
- ML service: http://localhost:8001/health

### Starting without secrets

A fresh checkout runs with **no API keys**. In development the backend creates
an ephemeral JWT secret in memory, so sessions simply reset when it restarts.
Mongo and ML still come from Docker Compose. The health check reports only
capability flags (`/api/health` → `features.voice`), never secret values. Typed
text works without Deepgram; `/api/voice` returns a clear `502` until
`DEEPGRAM_API_KEY` is supplied. To run completely key-free, delete or rename
`backend/.env` before `make up`.

Production is deliberately stricter: `MONGODB_URI` and `JWT_SECRET` are required
and missing values fail startup with an explicit error. `DEEPGRAM_API_KEY`
remains optional at boot so the typed pipeline can still be deployed.

Configure `MONGODB_URI`, `JWT_SECRET`, and `DEEPGRAM_API_KEY` in environment variables; app data is loaded from MongoDB.

## Development

```bash
make ml-data        # regenerate train/dev/test/golden data
make ml-train       # rebuild ONNX int8 artifact
make ml-eval        # dev/test metrics + report-only golden evaluation

make test           # all three test suites
make lint           # backend + frontend lint
make typecheck      # frontend TypeScript check
```

Each project can also be developed standalone — see its own README.

## Model snapshot (v1)

| Split | Intent accuracy | Slot span F1 | Latency p95 | Artifact size |
|-------|-----------------|--------------|-------------|---------------|
| held-out test | 0.9982 | 0.9302 | ~8 ms | ~0.64 MB |

Budgets: p95 ≤ 400 ms on 2 vCPU, artifact ≤ 300 MB. The 73-case golden set is
hand-written, never used for training or tuning, and reported separately.

## Out of scope

Billing/GST, payments, WhatsApp, proactive alerts, restock recommendations,
offline mode, iOS, voice confirmation, spoken replies, on-device inference,
external LLM APIs, automated retraining, and languages beyond Hindi/Hinglish/
English. Flutter packaging comes after the web app is validated.
