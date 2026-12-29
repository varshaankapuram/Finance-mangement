# FinTrack — Personal Finance Manager

A responsive personal finance application for tracking income, expenses, and monthly budgets, with interactive charts and a clean dashboard.

Built with **React.js**, **Node.js**, **Express.js**, and **MySQL**, plus zero-config fallbacks so it runs immediately with **browser localStorage** or a local **JSON file store** when MySQL isn't available.

## Features

- **Transaction management** — add, edit, delete, search, filter (type, category, date range) and sort income/expenses
- **Monthly budgets** — per-category limits with progress bars, over-budget warnings, and a summary view
- **Interactive dashboard** — income/expense/balance/savings-rate KPIs with month-over-month deltas, spending-by-category donut chart, budget overview, and a 6-month income vs expenses trend chart
- **RESTful API** — Express endpoints for transactions, budgets, categories, and aggregated summaries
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
| `GET` | `/api/summary?month=YYYY-MM` | KPIs, category breakdown, 6-month trend, budget progress |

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
│   └── schema.sql          # MySQL tables
├── scripts/dev.js          # Runs API and React dev server together
└── .env.example
```

## Tests

```bash
npm test
```
