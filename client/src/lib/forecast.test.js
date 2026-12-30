import { describe, it, expect } from 'vitest';
import { buildForecast, buildInsights } from './forecast.js';

describe('buildForecast', () => {
  it('projects balances from recurring rules and budgets', () => {
    const transactions = [{ type: 'income', amount: 1000, category: 'Salary', date: '2026-11-01' }];
    const recurring = [{ type: 'income', amount: 4000, category: 'Salary', day: 1 }];
    const result = buildForecast(transactions, recurring, { Housing: 1200 }, '2026-11', 3);
    expect(result.startingBalance).toBe(1000);
    expect(result.projectedIncome).toBe(4000);
    expect(result.projectedExpense).toBe(1200);
    expect(result.points).toHaveLength(3);
    expect(result.points[2].balance).toBe(9400);
  });

  it('falls back to trailing averages when no rules or budgets exist', () => {
    const transactions = [
      { type: 'income', amount: 3000, category: 'Salary', date: '2026-10-01' },
      { type: 'expense', amount: 1000, category: 'Housing', date: '2026-10-02' },
    ];
    const result = buildForecast(transactions, [], {}, '2026-11', 2);
    expect(result.projectedIncome).toBe(1000);
    expect(result.projectedExpense).toBe(333.33);
    expect(result.assumptions.incomeSource).toBe('3-month average income');
  });
});

describe('buildInsights', () => {
  it('detects a spending spike against recent months', () => {
    const transactions = [
      { type: 'expense', amount: 100, category: 'Dining', date: '2026-09-05' },
      { type: 'expense', amount: 100, category: 'Dining', date: '2026-10-05' },
      { type: 'expense', amount: 100, category: 'Dining', date: '2026-11-05' },
      { type: 'expense', amount: 300, category: 'Dining', date: '2026-12-05' },
    ];
    const insights = buildInsights(transactions, {}, '2026-12');
    expect(insights.some((i) => i.kind === 'spike' && i.title.includes('Dining'))).toBe(true);
  });
});
