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

test('JsonStore performs full transaction and budget CRUD', async () => {
  const store = new JsonStore();
  // Start from a clean in-memory state and skip disk persistence in tests
  store.load = async () => {};
  store.save = async () => {};

  const created = await store.createTransaction({
    type: 'expense', amount: 75.25, category: 'Groceries', date: '2026-12-10', note: 'Market',
  });
  assert.equal(created.type, 'expense');
  assert.equal(created.amount, 75.25);

  await store.createTransaction({
    type: 'income', amount: 3000, category: 'Salary', date: '2026-12-01', note: '',
  });

  const filtered = await store.listTransactions({ type: 'expense', q: 'market' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, created.id);

  const updated = await store.updateTransaction(created.id, { amount: 90 });
  assert.equal(updated.amount, 90);
  assert.equal(updated.category, 'Groceries');

  await store.setBudget('Groceries', { amount: 200 });
  assert.deepEqual(await store.listBudgets(), { Groceries: 200 });

  const summary = buildSummary(await store.listTransactions(), await store.listBudgets(), '2026-12');
  assert.equal(summary.income, 3000);
  assert.equal(summary.expenses, 90);
  assert.equal(summary.balance, 2910);
  assert.equal(summary.byCategory[0].amount, 90);
  assert.equal(summary.budgetProgress[0].percent, 45);
  assert.equal(summary.trend.length, 6);

  await store.deleteBudget('Groceries');
  assert.deepEqual(await store.listBudgets(), {});

  assert.equal(await store.deleteTransaction(created.id), true);
  assert.equal(await store.getTransaction(created.id), null);
  assert.equal(await store.deleteTransaction(created.id), false);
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
