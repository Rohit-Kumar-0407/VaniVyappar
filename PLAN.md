# VaniVyappar — Voice-First Business Operations Assistant (MVP)

## 1. Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│  Android App (Expo + React Native + TypeScript, Hermes)      │
│  • 5-tab bottom nav: Home, Inventory, Orders, Deliveries     │
│    Activity (+ Drafts/Settings/Import via secondary nav)      │
│  • Red mic button — hold (Short) / tap (Large) to record      │
│  • Wispr Flow STT via backend /v1/voice (key never in app)   │
│  • /v1/text fallback (typing)                                │
│  • Editable Review → Submit → Confirmation Summary → Undo    │
│  • Idempotency keys on confirm/undo; local draft persistence │
└──────────────────────────────────────────────────────────────┘
                         HTTPS (REST)
┌──────────────────────────────────────────────────────────────┐
│  Backend: Python 3.11+, FastAPI, SQLAlchemy 2, Alembic       │
│  PostgreSQL (Supabase-compatible) via docker-compose         │
│  • /v1/auth, /v1/voice, /v1/text, /v1/pending, /v1/actions   │
│    /v1/commits, /v1/inventory, /v1/orders, /v1/deliveries   │
│    /v1/summary/daily, /v1/import/products                    │
│  • Deterministic services: inventory, orders, deliveries     │
│    entity resolution, unit/date normalization, validation   │
│  • SpeechToText (WisprFlowSTT only) behind interface         │
│  • IntentParser (ModelIntentParser, ONNX int8) behind iface │
│  • Row locks, atomic commits, idempotency, RLS-ready         │
└──────────────────────────────────────────────────────────────┘
                         local CPU
┌──────────────────────────────────────────────────────────────┐
│  ML: IntentParser — char n-gram linear classifier + CRF      │
│    baseline; fine-tuned multilingual encoder (MuRIL/IndicBERT│
│    / XLM-R distilled) → ONNX int8 ≤300 MB                    │
│  • ml/data/ (generator + 150+ hand-written seed set)         │
│  • ml/artifacts/<version>/ + model card (Git LFS for large) │
│  • parse_feedback table = future training signal (collection│
│    only, no automated retraining)                            │
└──────────────────────────────────────────────────────────────┘
```

### Core principles (non-negotiable)
1. **Model only parses.** Validation, normalization, entity matching, stock math, DB writes are all deterministic code.
2. **Never guess.** Missing/ambiguous → blank, never defaulted, highlighted for review. No clarification dialogue.
3. **Tap-only confirmation.** Nothing written until Submit tap (except eligible Short-mode auto-confirm).
4. **Review before commit, undo after commit.**
5. **Everything auditable.** `audit_log`, `commits.summary`, `parse_feedback`.
6. **Voice in, visual out.** No spoken replies.
7. **Interfaces, one implementation each.** No external LLM API anywhere. No MockSTT.

## 2. Folder Structure (monorepo)

```
VaniVyappar/
├── PLAN.md
├── ASSUMPTIONS.md
├── README.md
├── .env.example
├── docker-compose.yml            # local Postgres
├── Makefile                      # make data / train / eval / test
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py               # FastAPI app + routers
│   │   ├── api/v1/               # routers: auth, voice, text, pending,
│   │   │                         # actions, commits, inventory, orders,
│   │   │                         # deliveries, summary, import
│   │   ├── core/                 # config (.env), security, idempotency
│   │   ├── db/                   # session, base, init_db seed
│   │   ├── models/               # SQLAlchemy 2.0 ORM models
│   │   ├── schemas/              # Pydantic v2 (ParseResult, Field, ...)
│   │   ├── services/             # deterministic domain services
│   │   │   ├── inventory.py
│   │   │   ├── orders.py
│   │   │   ├── deliveries.py
│   │   │   ├── entity.py         # name_key resolution
│   │   │   ├── units.py          # normalize_quantity
│   │   │   ├── datetime_.py      # date/time normalization
│   │   │   ├── commit.py         # atomic commit + undo
│   │   │   └── audit.py
│   │   ├── nlp/                  # intent parser + STT
│   │   │   ├── parser.py         # ModelIntentParser (ONNX)
│   │   │   ├── stt.py            # SpeechToText interface + WisprFlowSTT
│   │   │   └── normalizers.py    # shared deterministic normalization
│   │   └── workers/              # (future)
│   ├── alembic/                  # migrations + env.py
│   ├── tests/
│   │   ├── unit/                 # services, schemas
│   │   ├── golden/               # 60+ hand-written cases via /text
│   │   ├── live/                 # @pytest.mark.live Wispr Flow tests
│   │   └── conftest.py           # seeded DB fixtures
│   ├── ml/                       # (symlink/copy to ml/ at root)
│   ├── requirements.txt
│   ├── ruff.toml
│   ├── mypy.ini
│   └── Dockerfile
├── ml/
│   ├── data/                     # generator, seed set, gazetteers
│   ├── src/                      # training scripts, CRF, ONNX export
│   ├── artifacts/<version>/      # versioned ONNX + model card (Git LFS)
│   ├── model_card.md
│   └── requirements.txt
├── app/                          # Expo React Native (TypeScript)
│   ├── App.tsx
│   ├── assets/
│   ├── src/
│   │   ├── components/           # reusable UI (MicButton, ReviewCard, ...)
│   │   ├── screens/              # Login, Home, Review, Countdown, Summary,
│   │   │                         # Inventory, Orders, Deliveries, Activity,
│   │   │                         # Import, Settings
│   │   ├── navigation/           # bottom tab + stack
│   │   ├── services/             # api client, STT wrapper, storage
│   │   ├── store/                # draft reducer, cache invalidation
│   │   ├── types/                # TS types for API responses/UI
│   │   └── i18n/                 # en + hi strings
│   ├── __tests__/                # Jest + React Native Testing Library
│   ├── package.json
│   ├── tsconfig.json
│   ├── eslint.config.js
│   ├── .env.example
│   └── eas.json / app.json
├── .gitignore
└── .gitattributes                # Git LFS for ml artifacts
```

## 3. Phase Checklist

| Phase | Goal | Key Deliverables | Commit |
|-------|------|------------------|--------|
| 1 | Monorepo scaffold | docker-compose, SQLAlchemy models, Alembic migrations, seed data (ambiguous names/variants), `.env.example`, Ruff/mypy/eslint/tsc configs | `chore: scaffold monorepo, DB models, migrations, seed data` |
| 2 | Domain services | inventory, orders, deliveries, entity resolution, unit/date normalization + unit tests | `feat: deterministic domain services with unit tests` |
| 3 | Pending-action / commit / undo / auth | draft lifecycle, atomic commit, confirmation summary, audit, undo, JWT auth | `feat: draft commit undo audit and auth flow` |
| 4 | ML intent parser | data generator, baseline, fine-tuned encoder → ONNX int8, ModelIntentParser, model card | `feat: intent parser baseline + fine-tuned ONNX model` |
| 5 | STT + voice API | WisprFlowSTT, /v1/voice + /v1/text, golden suite (60+ cases), fidelity spike | `feat: Wispr Flow STT, voice API, golden test suite` |
| 6 | Android app | Expo app wired to API: both modes, review, summary, undo, dashboard | `feat: Expo Android app wired to backend API` |
| 7 | Import / daily summary / README | CSV/Excel import, daily summary, README (setup, diagram, metrics, privacy) | `feat: import, daily summary, README` |

Each phase: implement → write/run tests → lint/typecheck → commit with clear message.

## 4. Recording Conventions

- Tests run offline through `/text` against the real trained model + seeded DB.
- STT unit tests replay recorded real-API responses at HTTP layer; one `@pytest.mark.live` test uses real key.
- Golden suite never used for training, threshold tuning, or model selection.
- No secrets in repo; `.env.example` only.
- Commit after every phase.

## 5. Out of Scope (enforced)

Billing/GST, payments, WhatsApp, proactive alerts, restock recommendations, offline mode, website/PWA, iOS, voice confirmation, spoken replies, on-device model inference, any STT other than Wispr Flow, any external LLM API, automated retraining, Marathi/other languages.
