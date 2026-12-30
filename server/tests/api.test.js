import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';
import { JsonStore } from '../store.js';

let server;
let base;

before(async () => {
  process.env.NODE_ENV = 'test';
  const store = new JsonStore();
  store.load = async () => {};
  store.save = async () => {};
  server = createApp(store).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = response.status === 204 ? null : await response.json();
  return { status: response.status, headers: response.headers, body };
}

test('health returns driver and sets security headers', async () => {
  const res = await request('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.driver, 'json');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('transactions CRUD, filters and validation', async () => {
  const created = await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 42.5, category: 'Groceries', date: '2026-12-23', note: 'Market' }),
  });
  assert.equal(created.status, 201);
  const id = created.body.transaction.id;

  const invalid = await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 10, category: 'Food', date: '2026-02-31' }),
  });
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /valid YYYY-MM-DD/);

  const filtered = await request('/transactions?type=expense&q=market&from=2026-12-01&to=2026-12-31');
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.total, 1);
  assert.equal(filtered.body.transactions[0].id, id);

  const updated = await request(`/transactions/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ amount: 50 }),
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.transaction.amount, 50);

  assert.equal((await request('/transactions/does-not-exist')).status, 404);
  assert.equal((await request(`/transactions/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await request(`/transactions/${id}`, { method: 'DELETE' })).status, 404);
});

test('budgets and categories handle encoded names and duplicates', async () => {
  const budget = await request(`/budgets/${encodeURIComponent('50% Off')}`, {
    method: 'PUT',
    body: JSON.stringify({ amount: 120.5 }),
  });
  assert.equal(budget.status, 200);
  assert.equal(budget.body.budget.category, '50% Off');
  assert.equal((await request('/budgets')).body.budgets['50% Off'], 120.5);
  assert.equal((await request(`/budgets/${encodeURIComponent('50% Off')}`, { method: 'DELETE' })).status, 204);

  const cat = await request('/categories', {
    method: 'POST',
    body: JSON.stringify({ name: 'Pet Care', type: 'expense', color: '#22c55e' }),
  });
  assert.equal(cat.status, 201);
  const dup = await request('/categories', {
    method: 'POST',
    body: JSON.stringify({ name: 'pet care', type: 'expense' }),
  });
  assert.equal(dup.status, 400);
  assert.equal((await request(`/categories/${encodeURIComponent('Pet Care')}`, { method: 'DELETE' })).status, 204);
});

test('recurring rules validate day and support CRUD', async () => {
  const created = await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 5000, category: 'Salary', day: 1, note: 'Monthly' }),
  });
  assert.equal(created.status, 201);
  const id = created.body.recurring.id;

  const invalid = await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 100, category: 'Rent', day: 31 }),
  });
  assert.equal(invalid.status, 400);

  assert.equal((await request('/recurring')).body.total, 1);
  assert.equal((await request(`/recurring/${id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await request(`/recurring/${id}`, { method: 'DELETE' })).status, 404);
});

test('summary and forecast endpoints return analytics payloads', async () => {
  await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 3000, category: 'Salary', date: '2026-11-01' }),
  });
  await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 900, category: 'Dining', date: '2026-12-10' }),
  });
  await request('/budgets/Dining', { method: 'PUT', body: JSON.stringify({ amount: 400 }) });
  await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 3000, category: 'Salary', day: 1 }),
  });

  const summary = await request('/summary?month=2026-12');
  assert.equal(summary.status, 200);
  assert.equal(summary.body.expenses, 900);
  assert.equal(summary.body.budgetProgress[0].percent, 225);

  const forecast = await request('/forecast?month=2026-12&months=3');
  assert.equal(forecast.status, 200);
  assert.equal(forecast.body.forecast.points.length, 3);
  assert.equal(forecast.body.forecast.projectedIncome, 3000);
  assert.equal(forecast.body.forecast.projectedExpense, 400);
  assert.ok(Array.isArray(forecast.body.insights));
});
