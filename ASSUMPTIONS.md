# VaniVyappar — Assumptions (recorded per brief §1)

## Environment / tooling
- Docker is not installed on this machine, so `docker compose up` cannot be run locally here. The `docker-compose.yml` is still provided and documented so it works on any machine with Docker Desktop. Postgres connection details are in `.env.example` (Supabase-compatible URL format).
- No Android device/emulator is available locally, so the app cannot be built or run here. Build instructions (`npx expo run:android` / EAS) are documented in README.

## Backend
- Python 3.14 available locally; brief targets Python 3.11+. Code written to be 3.11-compatible.
- PostgreSQL/Supabase: schema uses standard SQLAlchemy 2.0 ORM; RLS policies included where practical but not enforced at runtime by app code (business scoping enforced in service layer queries).
- SQLAlchemy 2.0 async + sync session used consistently; migrations via Alembic.
- Decimal/NUMERIC for all quantities; never float.

## ML / model
- Model artifact stored via Git LFS under `ml/artifacts/<version>/`; not committed as plain git blobs.
- Training data: synthetic generator + hand-written seed set (≥150 utterances). Golden test set (60+ cases) never used for training/tuning/selection.
- Confidence calibration via temperature scaling on dev; TAU_HIGH=0.90, TAU_LOW=0.60, MARGIN=0.15 as defaults, tuned on dev.
- Model is tenant-agnostic (spans, not entity IDs).

## STT
- Wispr Flow Voice Interface API only. Backend-mediated: app uploads audio to `/v1/voice`; backend calls Wispr Flow with `WISPR_API_KEY` from env.
- Language hints: `hi` and `en`; Hinglish follows Wispr docs for auto-detect / code-switching.
- No MockSTT; STT unit tests replay recorded real-API responses; one `@pytest.mark.live` test uses real key.
- Both raw and formatted text kept when returned by Wispr Flow.

## Mobile
- Expo (React Native + TypeScript, Hermes), Android first.
- `expo-audio` (or current Expo recording API), `expo-secure-store`, `expo-document-picker`, one navigation library, one data-fetching/cache library.
- 16 kHz mono low-bitrate recording; recording kept until upload succeeds, retry + backoff.
- Idempotency keys on confirm/undo to prevent duplicate submissions.
- Online-only; offline mode out of scope; recording never lost on failure.

## Business rules
- Business timezone default Asia/Kolkata; stored as UTC timestamptz.
- `kal`/`parso` ambiguous between past/future → scheduling resolves to future; read intents use tense cues; undecidable → blank with both candidate dates.
- Unit conversions (peti/carton/dozen) per-product from `product_units`; if missing, unit is blank.
- Order reference resolved by customer + optional number/"latest"/"pending"; multiple open orders → blank with candidates (newest first).
- Reservation caps at available; shortfall handled by user choice (never pre-selected).
- Undo allowed only if invariants hold and no later commit touched same orders/deliveries.

## Security / privacy
- No secrets in repo; `.env.example` only. JWT access + refresh tokens stored in expo-secure-store.
- PINs hashed with bcrypt; seeded demo owner has PIN `1234` (documented in README, change in production).
- Access tokens (30 min) and refresh tokens (7 days) are stateless HS256 JWTs; there is no revocation denylist in the MVP. Deactivating a user takes effect on the next request because every request re-reads the user row.
- Login rate limiting is a per-process in-memory sliding window (5 attempts / 60 s). For multi-worker production, back it with a shared store; the dependency interface stays the same.
- Audio not stored by default; deleted after transcription; kept locally on device until upload succeeds.
- README notes audio leaves device to Wispr's cloud; pricing/terms/data handling to be reviewed before production.

## Testing
- Unit tests build ParseResult fixtures directly (do not need the model).
- Golden suite runs offline through `/text` against real trained model + seeded DB.
- Lint/typecheck: ruff + mypy (backend), eslint + tsc (app); zero hardcoded secrets.
