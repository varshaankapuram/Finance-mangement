import { useMemo } from 'react';
import { Icon } from './Icons.jsx';
import { DonutChart, TrendChart, ForecastChart, ProgressBar } from './Charts.jsx';
import { formatMoney, formatMonth, formatDate, formatShortMonth, colorForCategory } from '../lib/defaults.js';
import { percentChange } from '../lib/analytics.js';
import { buildForecast, buildInsights } from '../lib/forecast.js';

function Delta({ current, previous, invert = false }) {
  const change = percentChange(current, previous);
  const good = invert ? change <= 0 : change >= 0;
  return (
    <span className={`delta ${change === 0 ? 'flat' : good ? 'good' : 'bad'}`}>
      {change > 0 ? '+' : ''}{change}% vs last month
    </span>
  );
}

export function Dashboard({
  summary, transactions, categories, budgets, recurring, currency, month,
  onAddTransaction, onNavigate, onEditTransaction,
}) {
  const recent = [...transactions]
    .sort((a, b) => (b.date === a.date ? (b.createdAt || '').localeCompare(a.createdAt || '') : b.date.localeCompare(a.date)))
    .slice(0, 6);

  const forecast = useMemo(
    () => buildForecast(transactions, recurring, budgets, month),
    [transactions, recurring, budgets, month]
  );
  const insights = useMemo(
    () => buildInsights(transactions, budgets, month),
    [transactions, budgets, month]
  );

  const totalBudget = summary.budgetProgress.reduce((s, b) => s + b.limit, 0);
  const totalSpentBudgeted = summary.budgetProgress.reduce((s, b) => s + b.spent, 0);
  const budgetOverallPercent = totalBudget > 0 ? Math.round((totalSpentBudgeted / totalBudget) * 100) : 0;

  return (
    <div className="page dashboard">
      <div className="page-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Your financial snapshot for {formatMonth(month)}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddTransaction}>
          <Icon name="plus" size={17} /> Add transaction
        </button>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon income-icon"><Icon name="arrowDown" size={18} /></span><span>Income</span></div>
          <strong className="kpi-value income-text">{formatMoney(summary.income, currency)}</strong>
          <Delta current={summary.income} previous={summary.prevIncome} />
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon expense-icon"><Icon name="arrowUp" size={18} /></span><span>Expenses</span></div>
          <strong className="kpi-value expense-text">{formatMoney(summary.expenses, currency)}</strong>
          <Delta current={summary.expenses} previous={summary.prevExpenses} invert />
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon balance-icon"><Icon name="wallet" size={18} /></span><span>Net balance</span></div>
          <strong className={`kpi-value ${summary.balance < 0 ? 'expense-text' : ''}`}>{formatMoney(summary.balance, currency)}</strong>
          <Delta current={summary.balance} previous={summary.prevBalance} />
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon savings-icon"><Icon name="piggy" size={18} /></span><span>Savings rate</span></div>
          <strong className="kpi-value">{summary.savingsRate.toFixed(1)}%</strong>
          <span className="kpi-foot">{summary.transactionCount} transactions in {formatMonth(month).split(' ')[0]}</span>
        </div>
      </div>

      {insights.length > 0 && (
        <section className="card insights-card">
          <div className="card-head">
            <div><h2>Smart insights</h2><p>Automatic signals from your spending history</p></div>
          </div>
          <ul className="insights-list">
            {insights.map((insight) => (
              <li key={`${insight.kind}-${insight.title}`} className={`insight ${insight.tone}`}>
                <span className="insight-icon"><Icon name={insight.tone === 'warn' ? 'alert' : insight.tone === 'good' ? 'check' : 'budgets'} size={16} /></span>
                <span><strong>{insight.title}</strong><small>{insight.detail}</small></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="card-grid two-col">
        <section className="card">
          <div className="card-head">
            <div><h2>Spending by category</h2><p>Where your money went this month</p></div>
          </div>
          <DonutChart data={summary.byCategory} total={summary.expenses} currency={currency} categories={categories} />
        </section>

        <section className="card">
          <div className="card-head">
            <div><h2>Budget overview</h2><p>{summary.budgetProgress.length} active monthly budgets</p></div>
            <button type="button" className="link-btn" onClick={() => onNavigate('budgets')}>Manage <Icon name="chevronRight" size={14} /></button>
          </div>
          {summary.budgetProgress.length === 0 ? (
            <div className="empty-inline">
              <p>No budgets set yet.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('budgets')}>Set a budget</button>
            </div>
          ) : (
            <>
              <div className="budget-summary-line">
                <span>{formatMoney(totalSpentBudgeted, currency)} of {formatMoney(totalBudget, currency)} used</span>
                <strong className={budgetOverallPercent > 100 ? 'expense-text' : ''}>{budgetOverallPercent}%</strong>
              </div>
              <ProgressBar percent={budgetOverallPercent} tone={budgetOverallPercent > 100 ? 'danger' : budgetOverallPercent >= 80 ? 'warn' : 'normal'} />
              <ul className="mini-budget-list">
                {summary.budgetProgress.slice(0, 5).map((b) => (
                  <li key={b.category}>
                    <div className="mini-budget-row">
                      <span className="cat-dot" style={{ background: colorForCategory(b.category, categories) }} />
                      <span className="mini-budget-name">{b.category}</span>
                      <span className="mini-budget-nums">{formatMoney(b.spent, currency, { compact: true, maximumFractionDigits: 0, minimumFractionDigits: 0 })} / {formatMoney(b.limit, currency, { compact: true, maximumFractionDigits: 0, minimumFractionDigits: 0 })}</span>
                    </div>
                    <ProgressBar percent={b.percent} tone={b.percent > 100 ? 'danger' : b.percent >= 80 ? 'warn' : 'normal'} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div><h2>Income vs expenses</h2><p>Last 6 months</p></div>
        </div>
        <TrendChart trend={summary.trend} currency={currency} />
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>3-month cash-flow forecast</h2>
            <p>
              {formatMoney(forecast.projectedIncome, currency)} projected income ·{' '}
              {formatMoney(forecast.projectedExpense, currency)} projected expenses ({forecast.assumptions.incomeSource}, {forecast.assumptions.expenseSource})
            </p>
          </div>
          <button type="button" className="link-btn" onClick={() => onNavigate('settings')}>
            {recurring.length} recurring {recurring.length === 1 ? 'rule' : 'rules'} <Icon name="chevronRight" size={14} />
          </button>
        </div>
        <ForecastChart forecast={forecast} currency={currency} />
        {forecast.runwayMonths && (
          <p className="forecast-warning">
            <Icon name="alert" size={15} /> Projected balance turns negative in {formatShortMonth(forecast.points[forecast.runwayMonths - 1].month)}.
          </p>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <div><h2>Recent transactions</h2><p>Latest activity across all months</p></div>
          <button type="button" className="link-btn" onClick={() => onNavigate('transactions')}>View all <Icon name="chevronRight" size={14} /></button>
        </div>
        {recent.length === 0 ? (
          <div className="empty-inline">
            <p>No transactions yet. Add your first one to get started.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAddTransaction}><Icon name="plus" size={15} /> Add transaction</button>
          </div>
        ) : (
          <ul className="tx-list">
            {recent.map((tx) => (
              <li key={tx.id}>
                <button type="button" className="tx-list-btn" onClick={() => onEditTransaction(tx)}>
                  <span className="cat-dot large" style={{ background: colorForCategory(tx.category, categories) }} />
                  <span className="tx-list-info">
                    <strong>{tx.category}</strong>
                    <small>{tx.note ? `${tx.note} · ` : ''}{formatDate(tx.date)}</small>
                  </span>
                  <span className={`tx-amount ${tx.type}`}>
                    {tx.type === 'income' ? '+' : '−'}{formatMoney(tx.amount, currency)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
