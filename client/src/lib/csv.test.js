import { describe, it, expect } from 'vitest';
import { transactionsToCSV, parseTransactionsCSV } from './csv.js';

describe('CSV import / export', () => {
  it('round-trips transactions including quoted commas and notes', () => {
    const original = [
      { date: '2026-12-01', type: 'income', category: 'Salary', amount: 5200, note: 'Monthly, December' },
      { date: '2026-12-03', type: 'expense', category: 'Groceries', amount: 128.45, note: 'Said "hi"' },
    ];
    const csv = transactionsToCSV(original);
    const { transactions, skipped } = parseTransactionsCSV(csv);
    expect(skipped).toBe(0);
    expect(transactions).toHaveLength(2);
    expect(transactions[0].note).toBe('Monthly, December');
    expect(transactions[1].note).toBe('Said "hi"');
    expect(transactions[1].amount).toBe(128.45);
  });

  it('skips malformed rows and supports headerless CSV', () => {
    const csv = '2026-12-01,expense,Dining,25.50,Lunch\n2026-99-99,expense,Dining,10,Bad date\nbroken,row';
    const { transactions, skipped } = parseTransactionsCSV(csv);
    expect(transactions).toHaveLength(1);
    expect(skipped).toBe(2);
  });
});
