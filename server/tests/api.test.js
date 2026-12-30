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

async function request(path, options = {}, token = '') {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const body = response.status === 204 ? null : await response.json();
  return { status: response.status, headers: response.headers, body };
}

async function register(name, email, password = 'StrongPass123!') {
  const res = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  assert.equal(res.status, 201, res.body?.error);
  return res.body;
}

test('health returns driver and sets security headers', async () => {
  const res = await request('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.driver, 'json');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});

test('protected routes require a valid token', async () => {
  for (const path of ['/transactions', '/budgets', '/categories', '/recurring', '/summary', '/forecast']) {
    assert.equal((await request(path)).status, 401);
    assert.equal((await request(path, {}, 'invalid.jwt.token')).status, 401);
  }
});

test('register, login, /auth/me workflow and duplicate email handling', async () => {
  const created = await register('Alice', 'alice@example.com');
  assert.ok(created.token);
  assert.equal(created.user.email, 'alice@example.com');
  assert.equal(created.user.passwordHash, undefined);

  const me = await request('/auth/me', {}, created.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.id, created.user.id);

  const duplicate = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Other', email: 'ALICE@example.com', password: 'StrongPass123!' }),
  });
  assert.equal(duplicate.status, 409);

  const badLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'alice@example.com', password: 'WrongPass123!' }),
  });
  assert.equal(badLogin.status, 401);

  const login = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'ALICE@example.com', password: 'StrongPass123!' }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.id, created.user.id);
  assert.ok(login.body.token);

  const weak = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Weak', email: 'weak@example.com', password: '123' }),
  });
  assert.equal(weak.status, 400);

  assert.equal((await request('/auth/logout', { method: 'POST' }, created.token)).status, 204);
});

test('transactions CRUD, filters and validation are scoped to the signed-in user', async () => {
  const alice = await register('Alice Tx', 'alice.tx@example.com');
  const bob = await register('Bob Tx', 'bob.tx@example.com');
  const token = alice.token;
  const bobToken = bob.token;

  const created = await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 42.5, category: 'Groceries', date: '2026-12-23', note: 'Market' }),
  }, token);
  assert.equal(created.status, 201);
  const id = created.body.transaction.id;

  const invalid = await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 10, category: 'Food', date: '2026-02-31' }),
  }, token);
  assert.equal(invalid.status, 400);
  assert.match(invalid.body.error, /valid YYYY-MM-DD/);

  const filtered = await request('/transactions?type=expense&q=market&from=2026-12-01&to=2026-12-31', {}, token);
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.total, 1);
  assert.equal(filtered.body.transactions[0].id, id);

  // Bob cannot see, update, or delete Alice's transaction
  assert.equal((await request('/transactions', {}, bobToken)).body.total, 0);
  assert.equal((await request(`/transactions/${id}`, {}, bobToken)).status, 404);
  assert.equal((await request(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify({ amount: 1 }) }, bobToken)).status, 404);
  assert.equal((await request(`/transactions/${id}`, { method: 'DELETE' }, bobToken)).status, 404);

  const updated = await request(`/transactions/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ amount: 50 }),
  }, token);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.transaction.amount, 50);

  assert.equal((await request('/transactions/does-not-exist', {}, token)).status, 404);
  assert.equal((await request(`/transactions/${id}`, { method: 'DELETE' }, token)).status, 204);
  assert.equal((await request(`/transactions/${id}`, { method: 'DELETE' }, token)).status, 404);
});

test('budgets and categories handle encoded names and duplicates', async () => {
  const { token } = await register('Alice Settings', 'alice.settings@example.com');
  const budget = await request(`/budgets/${encodeURIComponent('50% Off')}`, {
    method: 'PUT',
    body: JSON.stringify({ amount: 120.5 }),
  }, token);
  assert.equal(budget.status, 200);
  assert.equal(budget.body.budget.category, '50% Off');
  assert.equal((await request('/budgets', {}, token)).body.budgets['50% Off'], 120.5);
  assert.equal((await request(`/budgets/${encodeURIComponent('50% Off')}`, { method: 'DELETE' }, token)).status, 204);

  const cat = await request('/categories', {
    method: 'POST',
    body: JSON.stringify({ name: 'Pet Care', type: 'expense', color: '#22c55e' }),
  }, token);
  assert.equal(cat.status, 201);
  const dup = await request('/categories', {
    method: 'POST',
    body: JSON.stringify({ name: 'pet care', type: 'expense' }),
  }, token);
  assert.equal(dup.status, 400);
  assert.equal((await request(`/categories/${encodeURIComponent('Pet Care')}`, { method: 'DELETE' }, token)).status, 204);
});

test('recurring rules validate day and support CRUD', async () => {
  const { token } = await register('Alice Recurring', 'alice.recurring@example.com');
  const created = await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 5000, category: 'Salary', day: 1, note: 'Monthly' }),
  }, token);
  assert.equal(created.status, 201);
  const id = created.body.recurring.id;

  const invalid = await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 100, category: 'Rent', day: 31 }),
  }, token);
  assert.equal(invalid.status, 400);

  assert.equal((await request('/recurring', {}, token)).body.total, 1);
  assert.equal((await request(`/recurring/${id}`, { method: 'DELETE' }, token)).status, 204);
  assert.equal((await request(`/recurring/${id}`, { method: 'DELETE' }, token)).status, 404);
});

test('summary and forecast endpoints return analytics payloads for the signed-in user', async () => {
  const { token } = await register('Alice Analytics', 'alice.analytics@example.com');
  await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 3000, category: 'Salary', date: '2026-11-01' }),
  }, token);
  await request('/transactions', {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 900, category: 'Dining', date: '2026-12-10' }),
  }, token);
  await request('/budgets/Dining', { method: 'PUT', body: JSON.stringify({ amount: 400 }) }, token);
  await request('/recurring', {
    method: 'POST',
    body: JSON.stringify({ type: 'income', amount: 3000, category: 'Salary', day: 1 }),
  }, token);

  const summary = await request('/summary?month=2026-12', {}, token);
  assert.equal(summary.status, 200);
  assert.equal(summary.body.expenses, 900);
  assert.equal(summary.body.budgetProgress[0].percent, 225);

  const forecast = await request('/forecast?month=2026-12&months=3', {}, token);
  assert.equal(forecast.status, 200);
  assert.equal(forecast.body.forecast.points.length, 3);
  assert.equal(forecast.body.forecast.projectedIncome, 3000);
  assert.equal(forecast.body.forecast.projectedExpense, 400);
  assert.ok(Array.isArray(forecast.body.insights));
});
