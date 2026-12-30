# FinTrack — Personal Finance Manager

[![CI](https://github.com/varshaankapuram/Finance-mangement/actions/workflows/ci.yml/badge.svg)](https://github.com/varshaankapuram/Finance-mangement/actions/workflows/ci.yml)

A responsive personal finance application for tracking income, expenses, and monthly budgets, with interactive charts, cash-flow forecasting, spending insights, and **profile-based authentication** so your data follows you across devices.

Built with **React.js**, **Node.js**, **Express.js**, and **MySQL**, plus zero-config fallbacks so it runs immediately with **browser localStorage** or a local **JSON file store** when MySQL isn't available.

## Features

- **Profile accounts** — register / sign in with email + password; bcrypt-hashed passwords, signed JWT sessions, and **per-user data isolation** on every API route
- **Transaction management** — add, edit, delete, search, filter (type, category, date range) and sort income/expenses
- **Monthly budgets** — per-category limits with progress bars, over-budget warnings, and a summary view
- **Interactive dashboard** — income/expense/balance/savings-rate KPIs with month-over-month deltas, spending-by-category donut chart, budget overview, 6-month income vs expenses trend, **smart insights**, and a **3-month cash-flow forecast**
- **Recurring rules** — define expected monthly income and bills; forecast projects future balances and flags the month your balance turns negative
- **Smart insights** — detects category spending spikes vs your 3-month average, over-budget categories, savings momentum, and spending concentration
- **RESTful API** — 21 Express endpoints for auth, transactions, budgets, categories, recurring rules, summaries, and forecasts
- **Hardened backend** — Helmet CSP/security headers, origin-allowlisted CORS, rate limiting, strict input validation, parameterized SQL, and atomic JSON writes
- **Database operations** — MySQL schema with parameterized queries and transactions; automatic JSON file fallback
- **Import / export** — CSV export & import, JSON backup & restore, sample data loader
- **Preferences** — light/dark/system theme, multi-currency formatting (USD default), custom categories, month navigation
- **Accessible & responsive** — semantic markup, keyboard-friendly dialogs, focus rings, reduced-motion support, mobile navigation

## Quick start (no database needed)

Requires Node.js 18+.

```bash
npm install
npm --prefix client install
npm run dev
```

This starts:
- React dev server: <http://localhost:5173>
- Express API: <http://localhost:4000>

By default the app opens in **Local storage** mode, so it works immediately offline. Click **Settings → Sign in to server → Create account** to save your data to an account (with MySQL unconfigured, Express persists accounts and data to `server/data.json`).

### Production build

```bash
export JWT_SECRET=$(openssl rand -hex 32)   # required in production
npm run build
npm start
```

Express serves the built React app and API together at <http://localhost:4000>.

## MySQL setup

1. Start MySQL locally and set credentials in `.env` (copy `.env.example` first):

   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=your_password
   DB_NAME=finance_manager
   JWT_SECRET=replace-with-openssl-rand-hex-32
   CORS_ORIGIN=http://localhost:5173
   ```

2. Create the database and tables:

   ```bash
   npm run db:setup
   ```

   (Or run `mysql -u root -p < server/schema.sql`.)

3. Start the server: `npm run dev:server`. It logs `Connected to MySQL`, creates tables automatically if needed, and seeds default categories for each new user. If MySQL is unreachable, it falls back to `server/data.json` without crashing.

## REST API

All `/api/*` data endpoints require `Authorization: Bearer <token>` except `/api/health`, `/api/auth/register`, and `/api/auth/login`. Every query is scoped to the authenticated `user_id`, so one account can never read or modify another account's data.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | No | Server status and active store driver |
| `POST` | `/api/auth/register` | No | Create account `{ name, email, password }` → `{ token, user }` |
| `POST` | `/api/auth/login` | No | Sign in `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | Yes | Restore the signed-in profile on reload |
| `POST` | `/api/auth/logout` | Yes | Stateless JWT logout acknowledgment (client clears token) |
| `GET` | `/api/transactions` | Yes | List transactions (`?type=&category=&from=&to=&q=`) |
| `POST` | `/api/transactions` | Yes | Create a transaction |
| `GET` | `/api/transactions/:id` | Yes | Get one transaction |
| `PUT` | `/api/transactions/:id` | Yes | Update a transaction |
| `DELETE` | `/api/transactions/:id` | Yes | Delete a transaction |
| `GET` | `/api/budgets` | Yes | List monthly budgets |
| `PUT` | `/api/budgets/:category` | Yes | Set a category budget `{ "amount": 500 }` |
| `DELETE` | `/api/budgets/:category` | Yes | Remove a budget |
| `GET` | `/api/categories` | Yes | List categories |
| `POST` | `/api/categories` | Yes | Create a custom category |
| `DELETE` | `/api/categories/:name` | Yes | Delete a custom category |
| `GET` | `/api/recurring` | Yes | List recurring income/bill rules |
| `POST` | `/api/recurring` | Yes | Create a recurring rule `{ type, amount, category, day, note }` |
| `DELETE` | `/api/recurring/:id` | Yes | Remove a recurring rule |
| `GET` | `/api/summary?month=YYYY-MM` | Yes | KPIs, category breakdown, 6-month trend, budget progress |
| `GET` | `/api/forecast?month=YYYY-MM&months=3` | Yes | 3-month cash-flow projection and smart insights |

Example (authenticated):

```bash
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"name":"Alex","email":"alex@example.com","password":"StrongPass123!"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl -X POST http://localhost:4000/api/transactions \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"type":"expense","amount":42.50,"category":"Groceries","date":"2026-12-23","note":"Supermarket"}'
```

## Project structure

```
finance-manager/
├── client/                 # React + Vite frontend
│   └── src/
│       ├── App.jsx         # State, auth session, views, theme, data actions
│       ├── styles.css      # Design tokens, light/dark themes, responsive layout
│       ├── lib/            # Data service (localStorage / REST), auth helpers, analytics, CSV, defaults
│       └── components/     # AuthView, Dashboard, TransactionsView, BudgetsView, SettingsView, Charts, Modals
├── server/
│   ├── index.js            # Express app entry
│   ├── api.js              # REST + auth route handlers
│   ├── auth.js             # bcrypt hashing, JWT signing/verification, requireAuth
│   ├── store.js            # MySQLStore + JsonStore (user-scoped) + validation
│   ├── analytics.js        # Monthly summaries and trends
│   ├── forecast.js         # Cash-flow projection and spending insights
│   ├── security.js         # Helmet, CORS allowlist, rate limiting
│   ├── schema.sql          # MySQL tables (users + user-scoped data)
│   └── tests/              # Unit + API integration tests
├── docs/ARCHITECTURE.md    # System diagram, storage tradeoffs, security model
├── .github/workflows/      # ci.yml + pages.yml
├── Dockerfile / render.yaml
├── scripts/dev.js          # Runs API and React dev server together
└── .env.example
```

## Tests & CI

```bash
npm test          # 12 server unit/integration tests + 9 client/Vitest tests
npm run check     # Syntax validation
npm run build     # Production bundle
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of the above plus `npm audit` on every push and pull request. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for engineering decisions and tradeoffs.

## Deployment

### Option A — Render full-stack (recommended for profile auth)

One service serves both the React app and Express API on a single origin — no CORS or extra config needed.

1. In Render → **New + → Blueprint** → connect the repo and apply `render.yaml`.
2. Set `JWT_SECRET` (generate with `openssl rand -hex 32`) and `CORS_ORIGIN=https://<your-service>.onrender.com`.
3. Your app is live at `https://<your-service>.onrender.com`. Register an account → add data → sign out → sign in again or open on another device: everything loads from your profile.
4. Optional: add `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` for durable MySQL storage. Without them, the JSON store is used (free-tier filesystem is ephemeral; free web services also sleep after inactivity).

### Option B — GitHub Pages frontend + Render API (two origin split)

GitHub Pages hosts the static React bundle; Render hosts only the authenticated Express API.

1. Deploy the API on Render first (Option A) and note its URL, e.g. `https://fintrack.onrender.com`.
2. In Render's `CORS_ORIGIN`, include **both** URLs, comma-separated:
   `https://fintrack.onrender.com,https://varshaankapuram.github.io`
3. In GitHub repo → **Settings → Secrets and variables → Actions → Variables → New repository variable**, set:
   - `VITE_API_URL` = `https://fintrack.onrender.com` (no trailing slash)
4. GitHub Actions (`pages.yml`) rebuilds the frontend with that URL baked in (`VITE_BASE=/Finance-mangement/`).
5. Live URL: `https://varshaankapuram.github.io/Finance-mangement/`. On first open, click **Sign in to server** (or **Create account**). Because sign-in uses a Bearer token in `Authorization` (not cookies), cross-origin login works without third-party cookie restrictions.

**Tradeoff:** Pages is fast, always-on, and permanent, but depends on a second free Render API service that may sleep and must keep `CORS_ORIGIN` in sync. Option A is simpler for a live full-stack demo.

### Option C — GitHub Pages frontend only (no account sync)

If `VITE_API_URL` is not set, Pages still serves the static app in **Local storage** mode (plus a "Use local-only mode on this device" fallback on the sign-in screen). Data stays in that browser only.

### Docker (Railway, Fly.io, VPS)

```bash
docker build -t fintrack .
docker run -p 4000:4000 -e NODE_ENV=production -e JWT_SECRET=$(openssl rand -hex 32) fintrack
```

The Express server serves both `/api` and the built React SPA on one port, and `/api/health` works as a container health check.
