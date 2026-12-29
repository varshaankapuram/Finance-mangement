import { Icon } from './Icons.jsx';
import { ProgressBar } from './Charts.jsx';
import { formatMoney, formatMonth, colorForCategory } from '../lib/defaults.js';

export function BudgetsView({ summary, categories, currency, month, onEditBudget, onAddBudget }) {
  const budgets = summary.budgetProgress;
  const totalLimit = budgets.reduce((s, b) => s + b.limit, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
  const overCount = budgets.filter((b) => b.spent > b.limit).length;
  const budgetedNames = new Set(budgets.map((b) => b.category));
  const unbudgeted = categories.filter((c) => c.type === 'expense' && !budgetedNames.has(c.name));

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Budgets</h1>
          <p>Monthly spending limits for {formatMonth(month)}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAddBudget} disabled={unbudgeted.length === 0}>
          <Icon name="plus" size={17} /> Set budget
        </button>
      </div>

      <div className="kpi-grid three">
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon balance-icon"><Icon name="budgets" size={18} /></span><span>Total budget</span></div>
          <strong className="kpi-value">{formatMoney(totalLimit, currency)}</strong>
          <span className="kpi-foot">{budgets.length} categories</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon expense-icon"><Icon name="arrowUp" size={18} /></span><span>Spent so far</span></div>
          <strong className="kpi-value">{formatMoney(totalSpent, currency)}</strong>
          <span className="kpi-foot">{totalLimit > 0 ? Math.round((totalSpent / totalLimit) * 100) : 0}% of total budget</span>
        </div>
        <div className="kpi-card">
          <div className="kpi-top"><span className="kpi-icon savings-icon"><Icon name={overCount ? 'alert' : 'check'} size={18} /></span><span>Status</span></div>
          <strong className={`kpi-value ${overCount ? 'expense-text' : 'income-text'}`}>{overCount ? `${overCount} over budget` : 'On track'}</strong>
          <span className="kpi-foot">{overCount ? 'Review your limits below' : 'All categories within limits'}</span>
        </div>
      </div>

      {budgets.length === 0 ? (
        <section className="card empty-state">
          <div className="empty-icon"><Icon name="piggy" size={24} /></div>
          <h3>No budgets yet</h3>
          <p>Set monthly limits for categories to see your progress at a glance.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddBudget}><Icon name="plus" size={15} /> Set your first budget</button>
        </section>
      ) : (
        <div className="budget-grid">
          {budgets.map((b) => {
            const tone = b.percent > 100 ? 'danger' : b.percent >= 80 ? 'warn' : 'normal';
            return (
              <section key={b.category} className={`card budget-card ${tone}`}>
                <div className="budget-card-head">
                  <span className="category-cell">
                    <span className="cat-dot large" style={{ background: colorForCategory(b.category, categories) }} />
                    <strong>{b.category}</strong>
                  </span>
                  <button type="button" className="icon-btn" onClick={() => onEditBudget(b.category)} aria-label={`Edit ${b.category} budget`} title="Edit budget">
                    <Icon name="edit" size={15} />
                  </button>
                </div>
                <div className="budget-numbers">
                  <strong>{formatMoney(b.spent, currency)}</strong>
                  <span>of {formatMoney(b.limit, currency)}</span>
                </div>
                <ProgressBar percent={b.percent} tone={tone} />
                <div className="budget-card-foot">
                  <span className={b.remaining < 0 ? 'expense-text' : 'muted'}>
                    {b.remaining < 0
                      ? `${formatMoney(Math.abs(b.remaining), currency)} over limit`
                      : `${formatMoney(b.remaining, currency)} left`}
                  </span>
                  <strong className={tone === 'danger' ? 'expense-text' : ''}>{b.percent}%</strong>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
