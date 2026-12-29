import { shiftMonth } from './defaults.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function monthsBack(month, count) {
  const result = [];
  for (let i = count - 1; i >= 0; i -= 1) result.push(shiftMonth(month, -i));
  return result;
}

export function buildSummary(transactions, budgets, month) {
  const monthTx = transactions.filter((t) => t.date.slice(0, 7) === month);
  const prevMonth = shiftMonth(month, -1);
  const prevTx = transactions.filter((t) => t.date.slice(0, 7) === prevMonth);

  const sum = (list, type) =>
    list.filter((t) => t.type === type).reduce((s, t) => s + Number(t.amount), 0);

  const income = sum(monthTx, 'income');
  const expenses = sum(monthTx, 'expense');
  const prevIncome = sum(prevTx, 'income');
  const prevExpenses = sum(prevTx, 'expense');

  const byCategoryMap = new Map();
  for (const tx of monthTx.filter((t) => t.type === 'expense')) {
    const entry = byCategoryMap.get(tx.category) || { category: tx.category, amount: 0, count: 0 };
    entry.amount += Number(tx.amount);
    entry.count += 1;
    byCategoryMap.set(tx.category, entry);
  }
  const byCategory = [...byCategoryMap.values()]
    .map((c) => ({ ...c, amount: round2(c.amount) }))
    .sort((a, b) => b.amount - a.amount);

  const trend = monthsBack(month, 6).map((m) => {
    const tx = transactions.filter((t) => t.date.slice(0, 7) === m);
    return {
      month: m,
      income: round2(sum(tx, 'income')),
      expense: round2(sum(tx, 'expense')),
    };
  });

  const budgetProgress = Object.entries(budgets)
    .map(([category, amount]) => {
      const spent = byCategoryMap.get(category)?.amount || 0;
      const limit = Number(amount);
      return {
        category,
        limit,
        spent: round2(spent),
        remaining: round2(limit - spent),
        percent: limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0,
      };
    })
    .sort((a, b) => b.percent - a.percent);

  return {
    month,
    income: round2(income),
    expenses: round2(expenses),
    balance: round2(income - expenses),
    savingsRate: income > 0 ? round2(((income - expenses) / income) * 100) : 0,
    transactionCount: monthTx.length,
    prevIncome: round2(prevIncome),
    prevExpenses: round2(prevExpenses),
    prevBalance: round2(prevIncome - prevExpenses),
    byCategory,
    trend,
    budgetProgress,
  };
}

export function percentChange(current, previous) {
  if (!previous) return current ? 100 : 0;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}
