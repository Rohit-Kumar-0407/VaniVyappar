# VaniVyappar — Assumptions (recorded per brief §1, updated for MERN)

## Environment / tooling
- Docker is not installed on this machine, so `docker compose up` cannot be run locally here. The root `docker-compose.yml` is provided and documented for any machine with Docker Desktop.
- No Android device/emulator is available locally. The website is built first; Flutter packaging is a later phase, not part of the MVP deliverable.
- Python 3.14 is available locally; ML code targets Python 3.11+. Node 20+ is assumed for the MERN backend.

## Architecture
- Three independent projects: `ml/` (Python parse service), `backend/` (Node/Express/MongoDB), `frontend/` (React/Vite web). The root is orchestration only.
- The browser never calls the ML service. `docs/API.md` is the only cross-project contract.
- Legacy FastAPI/SQLAlchemy backend and Expo React Native app remain in git history as a prototype; they are superseded by MERN.

## ML / model
- Model artifact stored via Git LFS under `ml/artifacts/<version>/`.
- Training data: synthetic generator + hand-written seed set (165 utterances, train only). Rendered examples are split 70/15/15 within each template family with exact-text deduplication, so held-out scores measure new values rather than unseen phrasings.
- Golden set (73 hand-written cases) has distinct phrasings and is never used for training, threshold tuning, or model selection. `src.eval` reports it after held-out metrics.
- Shipped baseline: char n-gram TF-IDF logistic classifier (ONNX int8) + exported CRF Viterbi span decoder. Test intent accuracy 0.9982, slot span F1 0.9302, p95 ~8 ms, artifact ~0.64 MB.
- Confidence thresholds TAU_HIGH=0.90, TAU_LOW=0.60, MARGIN=0.15 are set from dev behavior, never golden.
- Model is tenant-agnostic: tags spans, not entity IDs.
- Multilingual encoder upgrade is documented as a future path; not shipped or stubbed.

## Backend (MERN)
- MongoDB stores business data; tenant scoping is enforced on every query by `businessId`.
- All quantities/decimals use `decimal.js` strings; never JavaScript `number` for money.
- PINs hashed with bcrypt; seeded demo owner has phone `9999999999`, PIN `1234` (documented, change in production).
- JWT access (30 min) + refresh (7 days) HS256; stateless, no revocation denylist in MVP. Deactivated users take effect on the next request.
- Login rate limiting is per-process in-memory sliding window (5 attempts / 60 s); use a shared store for multi-worker production.
- Idempotency keys on confirm/undo. Undo allowed only if invariants hold and no later commit touched the same records.
- Where MongoDB transactions are unavailable, commits use deterministic ordered writes plus audit records; undo refuses with `cannot undo:` if state changed.

## STT
- Deepgram Pre-Recorded REST API only. Backend-mediated: browser uploads audio to `/api/voice`; backend calls Deepgram with `DEEPGRAM_API_KEY` from env.
- Official REST endpoint: `https://api.deepgram.com/v1/listen`, `Authorization: Token <key>`, raw 16 kHz WAV body, `model=nova-3&smart_format=true`. No unofficial SDK.
- Language hints: `hi` and `en` are passed as `language`; `hi_en` uses Nova-3 multilingual `language=multi` with `hi`/`en` hints.
- No MockSTT. Unit tests stub the HTTP layer; one `live.test.js` runs only with LIVE_STT=1 and a real key.
- Audio is deleted after transcription; never persisted server-side.

## Frontend
- React 18 + TypeScript + Vite website first; later wrapped with Flutter.
- 16 kHz mono recording in browser, upload with retry/backoff; recording kept locally until upload succeeds.
- Bearer tokens in localStorage for the web MVP (move to secure storage in the Flutter wrapper).
- Online-only; offline mode out of scope.

## Business rules
- Business timezone default Asia/Kolkata; stored as UTC ISO strings.
- `kal`/`parso` ambiguous between past/future → scheduling resolves to future; read intents use tense cues; undecidable → blank with both candidates.
- Unit conversions (peti/carton/dozen) per-product from `productUnits`; if missing, unit is blank.
- Order reference resolved by customer + optional number/"latest"/"pending"; multiple open orders → blank with candidates (newest first).
- Reservation caps at available; shortfall handled by user choice (never pre-selected).

## Security / privacy
- No secrets in repo; `.env.example` files only.
- README notes audio leaves the browser to Deepgram's cloud; review pricing/terms/data handling before production.
- Audit log records transcript, drafts, commits, undo, and parse feedback (corrections only; no automated retraining).

## Testing
- Unit tests build parse fixtures directly; golden suite runs through `/api/text` against the real parser contract and seeded MongoDB.
- Lint/typecheck: ruff + mypy (ML), eslint (backend/frontend), tsc (frontend).
