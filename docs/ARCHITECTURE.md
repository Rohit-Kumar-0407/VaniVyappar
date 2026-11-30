# VaniVyappar — Architecture (MERN + Python ML)

The repository contains three independent top-level projects. Each has its own
dependency manifest, environment example, tests, README, and container target.
The root only orchestrates them.

```
frontend/   React + TypeScript + Vite web app (Flutter wrapper planned later)
backend/    Node.js + Express + MongoDB (MERN API, business rules, auth, STT)
ml/         Python 3.11+ training + FastAPI inference service (parse only)
```

## Boundary rules (non-negotiable)

1. **The ML service only parses.** It classifies clauses and tags character
   spans. It never resolves tenant entities, numbers, units, dates, stock, or
   writes anything.
2. **All business decisions live in `backend/`.** Deterministic code resolves
   products/customers, normalizes quantities/dates, checks stock, builds typed
   action specs, and performs all database writes.
3. **Never guess.** Missing or ambiguous fields become `needs_check`/`blank`
   with candidates. There is no clarification dialogue and no defaulting.
4. **Tap-only confirmation.** Nothing is written before the Submit tap, except
   eligible Short-mode auto-confirm. Review before commit; undo after commit.
5. **Full auditability.** Every transcript, draft, commit, undo, and correction
   is recorded.
6. **Voice in, visual out.** No spoken replies, no voice confirmation.
7. **One implementation per interface.** No MockSTT, no external LLM API.
   STT is Deepgram only, called by the backend so the API key stays server-side.
8. **No money floats.** Quantities are decimal strings handled by `decimal.js`
   in Node; never JavaScript `number`.

## Request flow

```
Browser (mic / typing)
   -> backend /api/voice   -> Deepgram listen REST API (server-side key)
   -> backend /api/text    -> ml /parse (ONNX int8, local CPU)
   -> backend deterministic resolver -> pending draft (MongoDB)
   -> user reviews and taps Submit -> atomic commit + summary
   -> user taps Undo -> guarded undo + audit entry
```

## Interface contract

See `docs/API.md`. The contract is the only coupling between projects; no
project imports another project's runtime code.
