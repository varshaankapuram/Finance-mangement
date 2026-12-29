export function monthKey(dateString) {
  return String(dateString).slice(0, 7);
}

export function monthsBack(month, count) {
  const [year, m] = month.split('-').map(Number);
  const result = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, m - 1 - i, 1));
    result.push(
      `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    );
  }
  return result;
}

export function buildSummary(transactions, budgets, month) {
  const monthTx = transactions.filter((t) => monthKey(t.date) === month);
  const income = monthTx
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const expenses = monthTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const byCategoryMap = new Map();
  for (const tx of monthTx.filter((t) => t.type === 'expense')) {
    const entry = byCategoryMap.get(tx.category) || { category: tx.category, amount: 0, count: 0 };
    entry.amount += Number(tx.amount);
    entry.count += 1;
    byCategoryMap.set(tx.category, entry);
  }
  const byCategory = [...byCategoryMap.values()].sort((a, b) => b.amount - a.amount);

  const trend = monthsBack(month, 6).map((m) => {
    const tx = transactions.filter((t) => monthKey(t.date) === m);
    return {
      month: m,
      income: tx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0),
      expense: tx.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0),
    };
  });

  const budgetProgress = Object.entries(budgets)
    .map(([category, amount]) => {
      const spent = byCategoryMap.get(category)?.amount || 0;
      const limit = Number(amount);
      return {
        category,
        limit,
        spent,
        remaining: limit - spent,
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
    byCategory: byCategory.map((c) => ({ ...c, amount: round2(c.amount) })),
    trend: trend.map((t) => ({ ...t, income: round2(t.income), expense: round2(t.expense) })),
    budgetProgress: budgetProgress.map((b) => ({
      ...b,
      spent: round2(b.spent),
      remaining: round2(b.remaining),
    })),
  };
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
