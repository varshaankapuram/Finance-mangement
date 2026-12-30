import { formatMoney, formatShortMonth, colorForCategory } from '../lib/defaults.js';

export function DonutChart({ data, total, currency, categories }) {
  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = data.map((item) => {
    const fraction = total > 0 ? item.amount / total : 0;
    const dash = fraction * circumference;
    const seg = {
      ...item,
      color: colorForCategory(item.category, categories),
      dash,
      offset,
    };
    offset += dash;
    return seg;
  });

  return (
    <div className="donut-layout">
      <div className="donut-wrap">
        <svg viewBox="0 0 200 200" className="donut-svg" role="img" aria-label="Spending by category donut chart">
          <circle cx="100" cy="100" r={radius} fill="none" stroke="var(--chart-track)" strokeWidth="24" />
          {segments.map((seg) => (
            <circle
              key={seg.category}
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="24"
              strokeDasharray={`${Math.max(seg.dash - 2, 0)} ${circumference}`}
              strokeDashoffset={-seg.offset}
              transform="rotate(-90 100 100)"
            />
          ))}
          <text x="100" y="92" textAnchor="middle" className="donut-label">Total spent</text>
          <text x="100" y="116" textAnchor="middle" className="donut-value">
            {formatMoney(total, currency, { compact: true, maximumFractionDigits: 0, minimumFractionDigits: 0 })}
          </text>
        </svg>
      </div>
      <ul className="donut-legend">
        {segments.length === 0 && <li className="muted">No expenses this month</li>}
        {segments.map((seg) => (
          <li key={seg.category}>
            <span className="legend-dot" style={{ background: seg.color }} />
            <span className="legend-name">{seg.category}</span>
            <span className="legend-value">{formatMoney(seg.amount, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ trend, currency }) {
  const max = Math.max(1, ...trend.flatMap((t) => [t.income, t.expense]));
  const niceMax = Math.ceil(max / 500) * 500 || max;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="trend-chart">
      <div className="trend-plot">
        <div className="trend-grid" aria-hidden="true">
          {ticks.map((ratio) => (
            <div key={ratio} className="trend-grid-line" style={{ bottom: `${ratio * 100}%` }}>
              <span>{formatMoney(niceMax * ratio, currency, { notation: 'compact', maximumFractionDigits: 0, minimumFractionDigits: 0 })}</span>
            </div>
          ))}
        </div>
        <div className="trend-bars">
          {trend.map((item) => (
            <div key={item.month} className="trend-group" title={`${formatShortMonth(item.month)}: Income ${formatMoney(item.income, currency)}, Expenses ${formatMoney(item.expense, currency)}`}>
              <div className="trend-columns">
                <div className="trend-col income-col" style={{ height: `${(item.income / niceMax) * 100}%` }} />
                <div className="trend-col expense-col" style={{ height: `${(item.expense / niceMax) * 100}%` }} />
              </div>
              <span className="trend-month">{formatShortMonth(item.month)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="chart-legend">
        <span><i className="swatch income-swatch" /> Income</span>
        <span><i className="swatch expense-swatch" /> Expenses</span>
      </div>
    </div>
  );
}

export function ForecastChart({ forecast, currency }) {
  const max = Math.max(1, ...forecast.points.map((p) => Math.abs(p.balance)));
  return (
    <div className="forecast-chart">
      <div className="forecast-baseline">
        <span>Current balance</span>
        <strong className={forecast.startingBalance < 0 ? 'expense-text' : ''}>
          {formatMoney(forecast.startingBalance, currency)}
        </strong>
      </div>
      <div className="forecast-points">
        {forecast.points.map((p) => (
          <div className="forecast-point" key={p.month}>
            <div className="forecast-bar-track">
              <div
                className={`forecast-bar ${p.balance < 0 ? 'negative' : ''}`}
                style={{ height: `${Math.max(6, (Math.abs(p.balance) / max) * 100)}%` }}
              />
            </div>
            <strong className={p.balance < 0 ? 'expense-text' : ''}>
              {formatMoney(p.balance, currency, { compact: true, maximumFractionDigits: 0, minimumFractionDigits: 0 })}
            </strong>
            <span>{formatShortMonth(p.month)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProgressBar({ percent, tone = 'normal' }) {
  return (
    <div className="progress-track" role="progressbar" aria-valuenow={Math.min(percent, 100)} aria-valuemin="0" aria-valuemax="100">
      <div className={`progress-fill ${tone}`} style={{ width: `${Math.min(Math.max(percent, 0), 100)}%` }} />
    </div>
  );
}
