# VaniVyappar — Voice-First Business Operations Assistant

> Updated after the MERN decision (see `docs/ARCHITECTURE.md`). Earlier Python
> backend / Expo Android commits are retained in git history as a prototype;
> the architecture below supersedes them.

## Shape of the repository

Three independent projects, one thin root orchestration layer:

| Project | Stack | Runs on | Owns |
|---------|-------|---------|------|
| `ml/` | Python 3.11+, scikit-learn, CRF, ONNX int8, FastAPI | port 8001 | training, evaluation, `POST /parse` only |
| `backend/` | Node.js 20+, Express, MongoDB/Mongoose, Jest | port 8000 | auth, Deepgram STT, deterministic resolvers, drafts, commits, undo, audit, read APIs |
| `frontend/` | React 18 + TypeScript + Vite, Vitest/RTL | port 5173 | web UI, later wrapped with Flutter |

The browser never calls the ML service directly. See `docs/API.md` for the
exact request/response contract.

## Non-negotiables

1. The model only parses; all validation, normalization, entity matching,
   stock math, and writes are deterministic backend code.
2. Never guess. Missing/ambiguous → `blank`/`needs_check` with candidates; no
   defaulting and no clarification dialogue.
3. Tap-only confirmation, except eligible Short-mode auto-confirm.
4. Review before commit; undo after commit; full audit trail.
5. Voice in, visual out. No spoken replies or voice confirmation.
6. One implementation per interface: Deepgram STT only, local ONNX parser
   only, no external LLM API, no MockSTT.
7. Decimal arithmetic only (`decimal.js` in Node), never floating point money.
8. Tenant scoping on every query; no cross-business reads.

## Phases (new stack)

| Phase | Goal | Deliverables | Commit message |
|-------|------|--------------|----------------|
| M1 | Independent ML service | `ml/service/`, `/parse`, `/health`, `/model/info`, tests, README, Dockerfile, `.env.example`, artifact v1 | `feat: standalone python ML parse service` |
| M2 | MERN backend (core + lifecycle) | Express app, Mongo models, auth, DeepgramSTT, `/api/text`, `/api/voice`, deterministic resolvers, pending drafts, confirm/undo, idempotency, audit, read APIs, daily summary, CSV import, 73-case golden suite | `feat: standalone MERN backend with deterministic pipeline` |
| M3 | React web frontend | Vite app, 5-tab nav, mic, review, submission summary, undo, inventory/orders/deliveries, tests | `feat: standalone React web frontend` |
| M4 | Integration & docs | docker-compose, Makefile, root README, privacy/setup notes, end-to-end smoke test | `docs: integration setup and MERN architecture` |

Each phase: implement → test → lint/typecheck → commit. M2 combines the former
backend-core and commit/undo phases because the single Express app wires all
routes together; splitting them would leave an intermediate commit that cannot
start.

## Testing conventions

- ML golden set (73 hand-written cases) lives in `ml/data/` and is never used
  for training, threshold tuning, or model selection.
- Backend golden suite replays those cases through `/api/text` against the real
  ML service and a seeded MongoDB.
- `*.live.test` files require real credentials and are excluded offline.
- Frontend uses Vitest + React Testing Library; no real network calls in unit tests.

## Out of scope

Billing/GST, payments, WhatsApp, proactive alerts, restock recommendations,
offline mode, iOS, voice confirmation, spoken replies, on-device model
inference, external LLM APIs, automated retraining, Marathi/other languages.
Flutter packaging is a later step after the web app is validated.
