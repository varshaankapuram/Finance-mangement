# FinTrack — Personal Finance Manager

[![CI](https://github.com/varshaankapuram/Finance-mangement/actions/workflows/ci.yml/badge.svg)](https://github.com/varshaankapuram/Finance-mangement/actions/workflows/ci.yml)

A responsive personal finance application for tracking income, expenses, and monthly budgets, with interactive charts, cash-flow forecasting, and spending insights.

Built with **React.js**, **Node.js**, **Express.js**, and **MySQL**, plus zero-config fallbacks so it runs immediately with **browser localStorage** or a local **JSON file store** when MySQL isn't available.

## Features

- **Transaction management** — add, edit, delete, search, filter (type, category, date range) and sort income/expenses
- **Monthly budgets** — per-category limits with progress bars, over-budget warnings, and a summary view
- **Interactive dashboard** — income/expense/balance/savings-rate KPIs with month-over-month deltas, spending-by-category donut chart, budget overview, 6-month income vs expenses trend, **smart insights**, and a **3-month cash-flow forecast**
- **Recurring rules** — define expected monthly income and bills; forecast projects future balances and flags the month your balance turns negative
- **Smart insights** — detects category spending spikes vs your 3-month average, over-budget categories, savings momentum, and spending concentration
- **RESTful API** — 17 Express endpoints for transactions, budgets, categories, recurring rules, summaries, and forecasts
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

By default the app uses **browser localStorage**, so it works immediately offline. To use the REST API instead, open **Settings → Storage → Server API**. With MySQL unconfigured, Express persists to `server/data.json`.

### Production build

```bash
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
   ```

2. Create the database and tables:

   ```bash
   npm run db:setup
   ```

   (Or run `mysql -u root -p < server/schema.sql`.)

3. Start the server: `npm run dev:server`. It logs `Connected to MySQL`, creates tables automatically if needed, and seeds the default categories. If MySQL is unreachable, it falls back to `server/data.json` without crashing.

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status and active store driver |
| `GET` | `/api/transactions` | List transactions (`?type=&category=&from=&to=&q=`) |
| `POST` | `/api/transactions` | Create a transaction |
| `GET` | `/api/transactions/:id` | Get one transaction |
| `PUT` | `/api/transactions/:id` | Update a transaction |
| `DELETE` | `/api/transactions/:id` | Delete a transaction |
| `GET` | `/api/budgets` | List monthly budgets |
| `PUT` | `/api/budgets/:category` | Set a category budget `{ "amount": 500 }` |
| `DELETE` | `/api/budgets/:category` | Remove a budget |
| `GET` | `/api/categories` | List categories |
| `POST` | `/api/categories` | Create a custom category |
| `DELETE` | `/api/categories/:name` | Delete a custom category |
| `GET` | `/api/recurring` | List recurring income/bill rules |
| `POST` | `/api/recurring` | Create a recurring rule `{ type, amount, category, day, note }` |
| `DELETE` | `/api/recurring/:id` | Remove a recurring rule |
| `GET` | `/api/summary?month=YYYY-MM` | KPIs, category breakdown, 6-month trend, budget progress |
| `GET` | `/api/forecast?month=YYYY-MM&months=3` | 3-month cash-flow projection and smart insights |

Example:

```bash
curl -X POST http://localhost:4000/api/transactions \
  -H 'Content-Type: application/json' \
  -d '{"type":"expense","amount":42.50,"category":"Groceries","date":"2026-12-23","note":"Supermarket"}'
```

## Project structure

```
finance-manager/
├── client/                 # React + Vite frontend
│   └── src/
│       ├── App.jsx         # State, views, theme, data actions
│       ├── styles.css      # Design tokens, light/dark themes, responsive layout
│       ├── lib/            # Data service (localStorage / REST), analytics, CSV, defaults
│       └── components/     # Dashboard, TransactionsView, BudgetsView, SettingsView, Charts, Modals
├── server/
│   ├── index.js            # Express app entry
│   ├── api.js              # REST route handlers
│   ├── store.js            # MySQLStore + JsonStore + validation
│   ├── analytics.js        # Monthly summaries and trends
│   ├── forecast.js         # Cash-flow projection and spending insights
│   ├── security.js         # Helmet, CORS allowlist, rate limiting
│   ├── schema.sql          # MySQL tables (incl. recurring_rules)
│   └── tests/              # Unit + API integration tests
├── docs/ARCHITECTURE.md    # System diagram, storage tradeoffs, security model
├── .github/workflows/ci.yml
├── Dockerfile / render.yaml
├── scripts/dev.js          # Runs API and React dev server together
└── .env.example
```

## Tests & CI

```bash
npm test          # 10 server unit/integration tests + 6 client/Vitest tests
npm run check     # Syntax validation
npm run build     # Production bundle
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of the above plus `npm audit` on every push and pull request. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for engineering decisions and tradeoffs.

## Deployment

### GitHub Pages (frontend demo, live URL)

GitHub Pages hosts the **static React app** (localStorage mode) — perfect for a resume demo link. The Express/MySQL API is not hosted on Pages; use Render/Docker for the full backend.

1. Push this repo to GitHub (includes `.github/workflows/pages.yml`).
2. In GitHub repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow deploys on every push to `main`.
4. Live URL: `https://varshaankapuram.github.io/Finance-mangement/`

### Render (full-stack live link)

1. In Render → **New + → Blueprint** → connect the repo and apply `render.yaml`.
2. Your app is live at `https://<your-service>.onrender.com` (set `CORS_ORIGIN` to your actual URL).
3. Optional: add `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` in Render's Environment tab for durable MySQL storage. Without them, the JSON store is used (free-tier filesystem is ephemeral).

### Docker (Railway, Fly.io, VPS)

```bash
docker build -t fintrack .
docker run -p 4000:4000 -e NODE_ENV=production fintrack
```

The Express server serves both `/api` and the built React SPA on one port, and `/api/health` works as a container health check.

