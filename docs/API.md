# Interface contract (v1)

All JSON is UTF-8. Timestamps are ISO-8601 UTC strings. IDs are strings.
Amounts/quantities are decimal **strings** (e.g. `"12.500"`), never JSON numbers.

## 1. ML service (`ml`, default `http://localhost:8001`)

### `GET /health`
`{"status":"ok","model_version":"v1"}`

### `GET /model/info`
`{"version":"v1","approach":"char-ngram-tfidf-logreg + crf-viterbi","intent_accuracy_test":0.9982,"slot_f1_test":0.9302}`

### `POST /parse`
Request:
```json
{"text":"Rahul bhai ko 2 carton chawal do","language":"hi_en"}
```
Response:
```json
{
  "language":"hi_en",
  "intents":[
    {
      "type":"create_order",
      "issues":["missing delivery_date"],
      "fields":{
        "customer":{"value":"Rahul bhai","state":"needs_check","confidence":0.97,"candidates":[],"raw_span":"Rahul bhai"},
        "items":{"value":[{"product":"chawal","quantity":"2","unit":"carton"}],"state":"needs_check","confidence":0.97,"candidates":[],"raw_span":null}
      }
    }
  ]
}
```
Field states: `filled` (deterministic value), `needs_check` (spotted but needs
review), `blank` (missing/ambiguous; never defaulted). The ML service emits raw
span text and states only; it does not know tenant IDs.

## 2. MERN backend (`backend`, default `http://localhost:8000`)

### Auth
- `POST /api/auth/login` `{"phone":"9999999999","pin":"1234"}` → `{"accessToken","refreshToken","businessId"}`
- `POST /api/auth/refresh` `{"refreshToken"}` → `{"accessToken"}`
- Bearer token required on every other endpoint.

### Text / voice pipeline
- `POST /api/text`
  ```json
  {"text":"...","mode":"large","languageHint":"hi_en","autoConfirmEligible":false}
  ```
- `POST /api/voice` `multipart/form-data`: `audio` (16 kHz mono WAV), `mode`,
  `languageHint`, `autoConfirmEligible`. Backend calls Deepgram and deletes
  audio after transcription.
- Both return:
  ```json
  {
    "transcriptId":"...",
    "transcript":"...",
    "language":"hi_en",
    "parse":<ML /parse response>,
    "pending":<PendingOut|null>,
    "results":<read-only query results|null>,
    "warnings":["..."]
  }
  ```

### Drafts / commits
- `GET /api/pending?status=pending`
- `GET /api/pending/:id`
- `PATCH /api/pending/:id` `{"expectedVersion":1,"payload":{...},"summary":"..."}`
- `POST /api/pending/:id/reject`
- `POST /api/pending/:id/confirm` header `Idempotency-Key: <key>` → `{"commit":<CommitOut>}`
- `POST /api/commits/:id/undo` header `Idempotency-Key: <key>` → `{"commit":<CommitOut>}`
- `GET /api/commits?limit=50`

`PendingOut`: `{id,businessId,status,mode,summary,payload,version,transcriptId,autoConfirmEligible,createdAt,expiresAt}`

`ActionSpec` payload (typed, deterministic):
```json
{"actions":[
  {"type":"add_stock","productId":"...","quantityBase":"20.000","unit":"packet"},
  {"type":"create_order","customerId":"...","items":[{"productId":"...","quantityBase":"2.000","unit":"carton"}],"deliveryDate":null,"deliveryTime":null}
],"language":"hi_en","notes":null}
```
Action types: `add_stock`, `create_order`, `cancel_order`, `create_delivery`,
`mark_delivery_done`, `mark_delivery_missed`, `check_stock`, `list_orders`,
`list_deliveries`.

### Read / dashboard endpoints
- `GET /api/inventory` → `[{productId,name,variant,onHand,reserved,available,low}]`
- `GET /api/orders?status=&customerId=`
- `GET /api/deliveries?from=&to=`
- `GET /api/summary/daily?date=YYYY-MM-DD` → `{date,orders,deliveries,stockMovements,warnings}`
- `POST /api/import/products` `multipart/form-data` field `file` (CSV/XLSX) → `{created,updated,errors}`

### Failure codes
- 400 validation / ambiguous field that cannot form an action
- 401 unauthenticated, 403 wrong business
- 404 missing resource
- 409 version conflict, idempotency conflict, invalid state, undo not possible
- 502 upstream STT/ML failure (never fall back to a mock)

## 3. Frontend (`frontend`)

Uses only the backend API above. The ML service is never called from the
browser. The default base is the same-origin `/api` path, rewritten to the
backend by Vercel and proxied to `localhost:8000` by local Vite/nginx. Override
with `VITE_API_BASE` only when the API is on a different origin.
