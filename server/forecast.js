const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function shiftMonth(monthKey, delta) {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function totalByType(list, type) {
  return round2(
    list.filter((t) => t.type === type).reduce((sum, t) => sum + Number(t.amount), 0)
  );
}

/**
 * Projects cash flow using recurring income rules and monthly budgets,
 * falling back to the 3-month trailing average when no rules/budgets exist.
 */
export function buildForecast(transactions, recurring, budgets, month, months = 3) {
  const count = Math.max(1, Math.min(12, Number(months) || 3));
  const startingBalance = round2(
    transactions
      .filter((t) => String(t.date).slice(0, 7) <= month)
      .reduce((sum, t) => sum + (t.type === 'income' ? 1 : -1) * Number(t.amount), 0)
  );

  const history = Array.from({ length: 3 }, (_, i) => shiftMonth(month, -(i + 1)));
  const historyTx = transactions.filter((t) => history.includes(String(t.date).slice(0, 7)));
  const avgIncome = round2(totalByType(historyTx, 'income') / 3);
  const avgExpense = round2(totalByType(historyTx, 'expense') / 3);

  const recurringIncome = round2(totalByType(recurring, 'income'));
  const recurringExpense = round2(totalByType(recurring, 'expense'));
  const budgetTotal = round2(Object.values(budgets || {}).reduce((s, n) => s + Number(n), 0));

  const projectedIncome = recurring.length ? recurringIncome : avgIncome;
  const projectedExpense = budgetTotal > 0 ? budgetTotal : (recurring.length ? recurringExpense : avgExpense);

  let balance = startingBalance;
  let runwayMonths = null;
  const points = [];
  for (let i = 1; i <= count; i += 1) {
    const net = round2(projectedIncome - projectedExpense);
    balance = round2(balance + net);
    if (runwayMonths === null && balance < 0) runwayMonths = i;
    points.push({
      month: shiftMonth(month, i),
      income: projectedIncome,
      expense: projectedExpense,
      net,
      balance,
    });
  }

  return {
    month,
    startingBalance,
    projectedIncome,
    projectedExpense,
    assumptions: {
      incomeSource: recurring.length ? 'recurring rules' : '3-month average income',
      expenseSource: budgetTotal > 0 ? 'monthly budgets' : (recurring.length ? 'recurring rules' : '3-month average expense'),
    },
    runwayMonths,
    points,
  };
}

/**
 * Flags category spending spikes, budget overruns, savings momentum and
 * concentration risk relative to recent history.
 */
export function buildInsights(transactions, budgets, month) {
  const monthTx = transactions.filter((t) => String(t.date).slice(0, 7) === month);
  const currentByCategory = new Map();
  for (const tx of monthTx.filter((t) => t.type === 'expense')) {
    currentByCategory.set(tx.category, (currentByCategory.get(tx.category) || 0) + Number(tx.amount));
  }

  const history = [1, 2, 3].map((i) => shiftMonth(month, -i));
  const historyByCategory = new Map();
  for (const tx of transactions) {
    if (tx.type !== 'expense' || !history.includes(String(tx.date).slice(0, 7))) continue;
    const entry = historyByCategory.get(tx.category) || { total: 0, months: new Set() };
    entry.total += Number(tx.amount);
    entry.months.add(String(tx.date).slice(0, 7));
    historyByCategory.set(tx.category, entry);
  }

  const insights = [];

  for (const [category, current] of currentByCategory) {
    const base = historyByCategory.get(category);
    if (!base || base.months.size < 2) continue;
    const average = base.total / 3;
    if (average > 0 && current > average * 1.25 && current - average >= 25) {
      const pct = Math.round(((current - average) / average) * 100);
      insights.push({
        tone: 'warn',
        kind: 'spike',
        title: `Spending spike in ${category}`,
        detail: `${pct}% above your recent 3-month average.`,
      });
    }
  }

  const overBudget = Object.entries(budgets || {}).filter(
    ([category, limit]) => Number(limit) > 0 && (currentByCategory.get(category) || 0) > Number(limit)
  );
  if (overBudget.length) {
    insights.push({
      tone: 'warn',
      kind: 'over_budget',
      title: `${overBudget.length} ${overBudget.length === 1 ? 'category is' : 'categories are'} over budget`,
      detail: 'Review your limits in the Budgets view.',
    });
  }

  const income = totalByType(monthTx, 'income');
  const expenses = totalByType(monthTx, 'expense');
  if (income > 0 && expenses <= income * 0.7) {
    insights.push({
      tone: 'good',
      kind: 'savings',
      title: 'Strong savings momentum',
      detail: `You kept ${Math.round(((income - expenses) / income) * 100)}% of this month's income.`,
    });
  }

  const top = [...currentByCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top && expenses > 0 && top[1] / expenses >= 0.4) {
    insights.push({
      tone: 'info',
      kind: 'top_category',
      title: `${top[0]} dominates spending`,
      detail: `${Math.round((top[1] / expenses) * 100)}% of this month's expenses.`,
    });
  }

  const rank = { warn: 0, info: 1, good: 2 };
  return insights.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 4);
}
