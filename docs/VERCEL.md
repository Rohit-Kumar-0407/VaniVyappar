# Vercel deployment (multi-service project)

The repository is a single Vercel project with three services, defined in
`vercel.json`. Each service builds independently; shared public routing lives at
the top level.

| Service | Root | Exposure | Entry |
|---------|------|----------|-------|
| `frontend` | `frontend/` | public, `/` and `/home` (catch-all) | Vite build → `dist` |
| `backend` | `backend/` | public, `/api/*` | `src/index.js` (Express app export) |
| `ml` | `ml/` | internal only | `service.app:app` (FastAPI) |

Public requests keep their original path, so `/api/text` reaches the backend as
`/api/text` — matching its existing route mounts. `ml` has no public rewrite;
it is reachable only through a binding.

Frontend SPA routes are served by the catch-all rewrite: `/` opens the Voice
Assistant, and the Home button routes to `/home`. Other tabs use `/inventory`,
`/orders`, `/deliveries`, and `/billing`.

## Binding

`backend` declares a service binding to `ml` as `ML_SERVICE_URL`:

- Vercel injects the target's deployment-aware internal URL at **runtime**.
- Do **not** set `ML_SERVICE_URL` in the Vercel dashboard — it is generated.
- `backend/src/config.js` reads `process.env.ML_SERVICE_URL` and
  `backend/src/services/mlClient.js` calls `${ML_SERVICE_URL}/parse`.

The frontend does not need a binding: it runs in the browser and uses the
same-origin `/api` path. Bindings are not available during builds or in browser
code.

## Project environment variables to set in Vercel

Set these in the Vercel dashboard (do not commit them):

| Variable | Purpose |
|----------|---------|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Long random secret for HS256 tokens |
| `DEEPGRAM_API_KEY` | Deepgram server-side key |
| `CORS_ORIGINS` | Production frontend origin(s), comma-separated |
| `SEED_ON_START` | `1` for the first deploy to create the demo business; remove afterwards |

`MONGODB_URI` and `JWT_SECRET` are required in production; the app fails fast
with a named list if either is missing. `DEEPGRAM_API_KEY` is optional at boot:
typed `/api/text` works without it, while `/api/voice` reports `502` until a key
is configured. `/api/health` exposes only boolean capability flags, never
secret values.

Demo login after seeding: `9999999999` / PIN `1234`. Remove or change it before
real use.

## Verify locally

```bash
npx vercel dev          # runs all three services with binding variables injected
npx vercel dev --local  # no Vercel login needed
```

Then sign in and run one text order → review → Submit → Undo flow. The ML
service has no public URL; check it indirectly through `/api/text`.

## Deployment notes

- The ML service installs `requirements-service.txt`, not the training
  manifest, so the function stays small. It serves the ONNX artifact from
  `ml/artifacts/v1` via the parse-only FastAPI app.
- Those artifacts are tracked with Git LFS. Confirm the Vercel build hydrates
  LFS objects; if it checks out pointer files instead, `/parse` will return 503
  with an explicit artifact error. No fallback parser exists.
- MongoDB transactions require a replica set/Atlas cluster. Standalone Mongo
  uses the documented best-effort commit path.
- Live Deepgram transcription still requires a real `DEEPGRAM_API_KEY` and a
  16 kHz WAV upload to be verified end to end.
