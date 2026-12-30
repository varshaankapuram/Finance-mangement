# FinTrack — Architecture & Engineering Decisions

## System overview

```mermaid
flowchart LR
  subgraph Browser
    UI[React 18 + Vite SPA]
    LS[(localStorage)]
  end
  subgraph Node
    API[Express REST API]
    ANA[Analytics & Forecast Engine]
    SEC[Helmet · CORS · Rate Limit · Validation]
    STORE{Store Factory}
    JSON[(server/data.json)]
    MYSQL[(MySQL 8)]
  end

  UI -->|default offline mode| LS
  UI -->|optional Server API mode| SEC
  SEC --> API
  API --> ANA
  API --> STORE
  STORE -->|DB_HOST unset| JSON
  STORE -->|DB_HOST set, auto schema| MYSQL
  MYSQL -.->|unavailable: graceful fallback| JSON
```

## Storage strategy (the key tradeoff)

Personal finance apps fail at the first step when a database must be configured before the UI renders. FinTrack uses a **3-tier progressive storage model** so the same codebase is both zero-setup and production-capable:

| Tier | Driver | When used | Pros | Tradeoffs |
| --- | --- | --- | --- | --- |
| 1 | `localStorage` | Default in browser | Instant, offline, no server | Per-device, cleared with browser data, ~5 MB cap |
| 2 | `JsonStore` | Express with `DB_HOST` unset | Shared across devices on one server, atomic write via temp-file + rename | Single-process, no concurrent-write guarantees, ephemeral on free hosts |
| 3 | `MySQLStore` | `DB_HOST` configured | Relational integrity, parameterized queries, transactional category deletion, scales horizontally | Requires a running MySQL server and credentials |

`createStore()` attempts MySQL only when `DB_HOST` is set; if the connection or schema bootstrap fails it logs the reason and falls back to `JsonStore` instead of crashing. Switching modes in **Settings → Storage** changes only the `DataService` adapter — view components never talk to storage directly.

## API contract

All routes are under `/api` and return JSON (`204` on deletes). Validation errors return `400 { error }`, missing resources `404 { error }`.

| Group | Endpoints |
| --- | --- |
| Health | `GET /health` → `{ ok, driver, timestamp }` |
| Transactions | `GET/POST /transactions`, `GET/PUT/DELETE /transactions/:id` (`?type=&category=&from=&to=&q=`) |
| Budgets | `GET /budgets`, `PUT/DELETE /budgets/:category` |
| Categories | `GET/POST /categories`, `DELETE /categories/:name` |
| Recurring rules | `GET/POST /recurring`, `DELETE /recurring/:id` |
| Analytics | `GET /summary?month=YYYY-MM`, `GET /forecast?month=YYYY-MM&months=3` |

Both server and client contain deterministic analytics modules (`server/analytics.js` + `client/src/lib/analytics.js`, `server/forecast.js` + `client/src/lib/forecast.js`). The duplication is intentional: offline mode needs the exact same calculations as the API, and both sides are covered by tests.

## Forecasting & insights

- **Cash-flow forecast:** starting balance (all transactions through the selected month) + 3 projected months. Income comes from recurring income rules (falls back to trailing 3-month average); expenses come from monthly budgets (falls back to recurring expenses or trailing average). A `runwayMonths` field flags the first month where the projected balance turns negative.
- **Smart insights:** compares each category's current spend against its 3-month average to flag >25% and ≥$25 spikes, counts over-budget categories, detects strong savings rate, and highlights spending concentration.

## Security hardening

- `helmet` sets CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and HSTS (in production).
- `cors` uses an explicit origin allowlist (`CORS_ORIGIN`, default `http://localhost:5173`); same-origin requests are allowed.
- `express-rate-limit` caps requests at 500 / 15 min per IP (disabled in `NODE_ENV=test`).
- `express.json({ limit: '2mb' })` bounds payload size; `x-powered-by` is disabled.
- Every write is validated with strict rules: ISO calendar dates (rejects `2026-02-31`), positive amounts ≤ 1e12, category name ≤ 64 chars, note ≤ 255 chars, recurring day 1–28.
- SQL uses parameterized queries everywhere; `deleteCategory` wraps budget + category deletion in a transaction; `JsonStore.save()` writes to a temp file and renames atomically.

## Testing pyramid

| Layer | Tool | Coverage |
| --- | --- | --- |
| Unit | `node:test`, Vitest | Validation, summary, forecast, insights, CSV parsing/round-trip |
| API integration | `node:test` + ephemeral Express server | All route groups, status codes, security headers, encoded names |
| Component | Vitest + Testing Library + happy-dom | Filtering, rendering, user interactions |

Run everything with `npm test`; CI (`.github/workflows/ci.yml`) runs syntax checks, tests, production build, and `npm audit` on every push/PR.

## Known limitations & next scaling steps

- **Single-user by design:** no authentication yet. Next step: `bcrypt` + JWT in `HttpOnly` cookies and per-user `user_id` scoping on every table.
- **Free-tier storage is ephemeral:** hosts like Render free reset the filesystem on restart. Attach managed MySQL or a persistent volume for durable demos.
- **Forecast is rules-based, not ML:** deterministic and explainable; could later add seasonality or bank-feed ingestion.

## Deployment

See the [Deployment section in README.md](../README.md#deployment) for Render blueprint, Docker, and managed-MySQL instructions.
