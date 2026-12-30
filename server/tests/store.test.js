import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JsonStore, validateTransaction, ValidationError } from '../store.js';
import { buildSummary } from '../analytics.js';

test('validateTransaction enforces type, amount, category and date', () => {
  assert.deepEqual(
    validateTransaction({ type: 'expense', amount: '12.345', category: ' Groceries ', date: '2026-12-23', note: ' Milk ' }),
    { type: 'expense', amount: 12.35, category: 'Groceries', date: '2026-12-23', note: 'Milk' }
  );
  assert.throws(() => validateTransaction({ type: 'expense', amount: -1, category: 'Food', date: '2026-12-23' }), ValidationError);
  assert.throws(() => validateTransaction({ type: 'transfer', amount: 5, category: 'Food', date: '2026-12-23' }), ValidationError);
  assert.throws(() => validateTransaction({ type: 'expense', amount: 5, category: 'Food', date: '12/23/2026' }), ValidationError);
  assert.throws(() => validateTransaction({ type: 'expense', amount: 5, category: 'Food', date: '2026-02-31' }), ValidationError);
});

test('JsonStore isolates users and performs full transaction and budget CRUD', async () => {
  const store = new JsonStore();
  // Start from a clean in-memory state and skip disk persistence in tests
  store.load = async () => {};
  store.save = async () => {};

  const alice = await store.createUser({ name: 'Alice', email: 'ALICE@example.com', passwordHash: 'hash' });
  const bob = await store.createUser({ name: 'Bob', email: 'bob@example.com', passwordHash: 'hash' });
  assert.equal(alice.email, 'alice@example.com');
  assert.equal((await store.findUserByEmail('Alice@Example.com')).id, alice.id);
  assert.equal((await store.getUserById(bob.id)).name, 'Bob');

  const a = store.forUser(alice.id);
  const b = store.forUser(bob.id);

  const created = await a.createTransaction({
    type: 'expense', amount: 75.25, category: 'Groceries', date: '2026-12-10', note: 'Market',
  });
  assert.equal(created.type, 'expense');
  assert.equal(created.amount, 75.25);

  await a.createTransaction({
    type: 'income', amount: 3000, category: 'Salary', date: '2026-12-01', note: '',
  });
  await b.createTransaction({
    type: 'expense', amount: 999, category: 'Shopping', date: '2026-12-01', note: 'Bob only',
  });

  const filtered = await a.listTransactions({ type: 'expense', q: 'market' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, created.id);
  assert.equal((await a.listTransactions()).length, 2);
  assert.equal((await b.listTransactions()).length, 1);
  assert.equal(await b.getTransaction(created.id), null);
  assert.equal(await b.deleteTransaction(created.id), false);

  const updated = await a.updateTransaction(created.id, { amount: 90 });
  assert.equal(updated.amount, 90);
  assert.equal(updated.category, 'Groceries');

  await a.setBudget('Groceries', { amount: 200 });
  await b.setBudget('Shopping', { amount: 1000 });
  assert.deepEqual(await a.listBudgets(), { Groceries: 200 });
  assert.deepEqual(await b.listBudgets(), { Shopping: 1000 });

  const summary = buildSummary(await a.listTransactions(), await a.listBudgets(), '2026-12');
  assert.equal(summary.income, 3000);
  assert.equal(summary.expenses, 90);
  assert.equal(summary.balance, 2910);
  assert.equal(summary.byCategory[0].amount, 90);
  assert.equal(summary.budgetProgress[0].percent, 45);
  assert.equal(summary.trend.length, 6);

  await a.deleteBudget('Groceries');
  assert.deepEqual(await a.listBudgets(), {});

  assert.equal(await a.deleteTransaction(created.id), true);
  assert.equal(await a.getTransaction(created.id), null);
  assert.equal(await a.deleteTransaction(created.id), false);
});

test('buildSummary computes savings rate and over-budget percentage', () => {
  const transactions = [
    { type: 'income', amount: 1000, category: 'Salary', date: '2026-11-01', note: '' },
    { type: 'expense', amount: 250, category: 'Dining', date: '2026-11-05', note: '' },
  ];
  const summary = buildSummary(transactions, { Dining: 200 }, '2026-11');
  assert.equal(summary.savingsRate, 75);
  assert.equal(summary.budgetProgress[0].percent, 125);
  assert.equal(summary.budgetProgress[0].remaining, -50);
});
