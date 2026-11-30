# VaniVyappar backend (Node.js / MERN)

Standalone Node.js 20 + Express + MongoDB backend. It replaces the former Python
prototype in this directory. All business rules are deterministic and live here;
the Python ML service is **parse-only** and is called over HTTP.

## Quick start

```bash
cd backend
cp .env.example .env          # set JWT_SECRET, MONGODB_URI and ML_SERVICE_URL
npm install
npm run seed                  # idempotent demo seed
npm run dev                   # http://localhost:8000/health
```

Seeded demo owner: phone `9999999999`, PIN `1234`.

Production:

```bash
npm start
# or
docker build -t vanivyappar-backend .
docker run --env-file .env -p 8000:8000 vanivyappar-backend
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | `node --watch src/server.js` |
| `npm start` | `node src/server.js` |
| `npm run seed` | Seed the demo business, owner, products, customers and inventory |
| `npm test` | Full Jest suite (live STT excluded) |
| `npm run test:live` | Opt-in real Deepgram test (`LIVE_STT=1 LIVE_AUDIO_PATH=...`) |
| `npm run lint` | ESLint 9 flat config |

## Architecture

- `src/app.js` – injectable Express app factory. Production uses
  `MongoRepository`; tests inject `MemoryRepository` and a stubbed ML HTTP client.
- `src/services/normalizers.js` – decimal strings, Hindi/Hinglish/Devanagari
  number words, unit aliases and business-hours date/time expressions.
- `src/services/entity.js` – exact → alias → fuzzy entity resolution with a
  0.15 margin; ambiguity returns `blank` plus candidates, never an ID.
- `src/services/parseActions.js` – converts parse-only intents/spans into typed
  `ActionSpec` drafts or read-only results. No value is guessed or defaulted.
- `src/services/pipeline.js` – one transcript → ML parse → deterministic
  resolution → audit flow shared by `/api/text` and `/api/voice`.
- `src/services/pending.js`, `commit.js` – reviewed drafts, transactions,
  commit recipes and guarded undo recipes.
- `src/services/mlClient.js` – the only ML integration: `POST {ML_SERVICE_URL}/parse`
  with `{text, language}`; upstream failure is a `502`, with no fallback parser.
- `src/services/stt.js` – one production implementation: Deepgram Pre-Recorded
  REST API. The key stays server-side and audio is memory-only.
- `src/repositories/mongo.js` – every query is `businessId`-scoped; commits run
  in a Mongo transaction when the deployment supports them.

All quantities/amounts are decimal strings (6-place base quantization via
`decimal.js`). No JSON numbers are used for money or stock.

## Boundaries and safety

- Bearer JWT carries `businessId`; `authenticate()` re-reads the user on every
  request and deactivated users lose access immediately.
- `Idempotency-Key` is required for confirm and undo. Replaying a key is a
  no-op; reusing it for a different resource is `409`.
- Undo refuses changed state with `409` and a detail prefixed `cannot undo:`.
- Audio is never written to disk or MongoDB. There is no `MockSTT`.
- Unsupported or ambiguous intents produce warnings and unresolved (`null` +
  `needsCheck`) fields instead of invented actions. `edit_order` and
  `undo_last` produce no draft; use `PATCH /api/pending/:id` or
  `POST /api/commits/:id/undo` explicitly.

## Secrets and key-free startup

No source file contains a real credential. Runtime configuration reads
`MONGODB_URI`, `JWT_SECRET`, `DEEPGRAM_API_KEY` and `ML_SERVICE_URL` from the
environment (local `backend/.env` is git-ignored, Vercel uses dashboard env
vars).

- Development starts with no keys. `JWT_SECRET` falls back to a random in-memory
  value, so tokens are invalidated on restart.
- Deepgram is validated only inside `DeepgramSTT.transcribe()`. With no key,
  `/api/voice` fails with `502` and typed `/api/text` keeps working.
- `/api/health` exposes boolean capability flags only, never values.
- Production requires `MONGODB_URI` and `JWT_SECRET`; startup fails fast with a
  named list of missing variables.

## API

See [`docs/API.md`](../docs/API.md) for the exact contract. Routes implemented:

`/api/auth`, `/api/text`, `/api/voice`, `/api/pending` (+ confirm/reject),
`/api/commits` (+ undo), `/api/inventory`, `/api/orders`, `/api/deliveries`,
`/api/summary/daily`, `/api/import/products`.

## Tests

`npm test` runs unit/integration tests plus 73 hand-written golden cases from
`test/fixtures/golden.jsonl`. The golden parser stub only reproduces the ML
transport from clause intents/spans; all entity resolution and business logic
under test is the real backend code. `live.test.js` is skipped unless
`LIVE_STT=1`.

## Limitations

- MongoDB transactions require a replica set or sharded cluster. On a lone
  standalone `mongod`, commits fall back to a non-atomic best-effort path.
- The ML service must be running for `/api/text` and `/api/voice`; there is
  deliberately no offline parser fallback.
- The CSV/XLSX importer supports simple headers and the first worksheet only
  (no formulas, styles or multi-sheet workbooks).
- Login rate limiting is per process; use a shared store for multi-worker
  deployments.
- The Deepgram live test requires a real `DEEPGRAM_API_KEY` and a local audio file.
