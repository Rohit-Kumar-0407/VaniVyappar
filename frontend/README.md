# VaniVyappar frontend

Standalone React 18 + TypeScript + Vite web app (M4). Flutter wrapping comes
later; the legacy Expo prototype in `app/` is untouched.

The browser talks **only** to the backend (`docs/API.md`). It never calls the
ML service, never calls an external LLM, and there is no voice confirmation or
spoken reply — voice in, visual out.

## Setup

```bash
cd frontend
npm install
cp .env.example .env       # VITE_API_BASE=http://localhost:8000/api
npm run dev                # http://localhost:5173
```

Demo login (backend seed): phone `9999999999`, PIN `1234`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck then production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Vitest + React Testing Library (offline, mocked fetch) |
| `npm run lint` | ESLint flat config with typescript-eslint |
| `npm run typecheck` | `tsc --noEmit` |

## Behaviour notes

- Five-tab bottom nav: Home, Inventory, Orders, Deliveries, Activity. Settings
  and product import are reachable from the header/Inventory screens.
- Home supports hold-to-record and tap-to-record (toggle on the mic button),
  MediaRecorder capture with 16 kHz mono WAV conversion when Web Audio is
  available, plus a typed-text fallback. WebM is uploaded as-is if decoding is
  unavailable.
- Parsed fields are shown with their real `filled` / `needs_check` / `blank`
  state. Candidate chips are **never preselected**. Edits are held locally
  until the user taps Submit; only then does the app PATCH the draft and
  confirm it with a fresh `crypto.randomUUID()` idempotency key.
- Short-mode auto-confirm is only a request flag sent to the backend; the
  backend decides eligibility. The frontend never auto-writes.
- Confirm and undo use idempotency keys. Undo is offered from the commit
  summary and the activity log.
- Access/refresh tokens and preferences are stored in `localStorage` for the
  web MVP. A Flutter wrapper should move tokens to platform secure storage.
- Audio leaves the browser and is transcribed by the backend through Wispr
  Flow; the backend deletes it after transcription. Review privacy/pricing
  before production use.

## Docker

```bash
docker build -t vanivyappar-frontend .
docker run --rm -p 8080:80 vanivyappar-frontend
```

The multi-stage image builds with Node and serves static files through nginx
with an SPA fallback. At runtime the browser resolves `VITE_API_BASE` from the
build-time `.env`; rebuild the image if the backend URL changes.
