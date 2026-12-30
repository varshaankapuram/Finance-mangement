import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildForecast, buildInsights } from '../forecast.js';

test('buildForecast uses recurring income and budgets, and detects runway', () => {
  const transactions = [
    { type: 'income', amount: 2000, category: 'Salary', date: '2026-11-01' },
    { type: 'expense', amount: 500, category: 'Housing', date: '2026-11-02' },
  ];
  const recurring = [{ type: 'income', amount: 2000, category: 'Salary', day: 1 }];
  const budgets = { Housing: 1800 };

  const result = buildForecast(transactions, recurring, budgets, '2026-11', 3);
  assert.equal(result.startingBalance, 1500);
  assert.equal(result.projectedIncome, 2000);
  assert.equal(result.projectedExpense, 1800);
  assert.equal(result.points.length, 3);
  assert.equal(result.points[0].balance, 1700);
  assert.equal(result.points[2].balance, 2100);
  assert.equal(result.runwayMonths, null);

  const tight = buildForecast(transactions, recurring, { Housing: 2600 }, '2026-11', 3);
  assert.equal(tight.points[0].balance, 900);
  assert.equal(tight.points[1].balance, 300);
  assert.equal(tight.points[2].balance, -300);
  assert.equal(tight.runwayMonths, 3);
});

test('buildInsights flags category spikes and over-budget categories', () => {
  const transactions = [
    { type: 'income', amount: 5000, category: 'Salary', date: '2026-12-01' },
    { type: 'expense', amount: 100, category: 'Dining', date: '2026-09-10' },
    { type: 'expense', amount: 100, category: 'Dining', date: '2026-10-10' },
    { type: 'expense', amount: 100, category: 'Dining', date: '2026-11-10' },
    { type: 'expense', amount: 300, category: 'Dining', date: '2026-12-10' },
  ];
  const insights = buildInsights(transactions, { Dining: 200 }, '2026-12');
  assert.ok(insights.some((i) => i.kind === 'spike' && i.title.includes('Dining')));
  assert.ok(insights.some((i) => i.kind === 'over_budget'));
  assert.ok(insights.some((i) => i.kind === 'savings'));
});
