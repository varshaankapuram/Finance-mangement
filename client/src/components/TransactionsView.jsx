import { useMemo, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import { formatMoney, formatDate, colorForCategory } from '../lib/defaults.js';

export function TransactionsView({
  transactions, categories, currency,
  onAdd, onEdit, onDelete, onExportCSV, onImportCSV,
}) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [category, setCategory] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('date-desc');
  const fileRef = useRef(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = transactions.filter((t) => {
      if (type !== 'all' && t.type !== type) return false;
      if (category !== 'all' && t.category !== category) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      if (q && !`${t.category} ${t.note || ''} ${t.amount}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const sorters = {
      'date-desc': (a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''),
      'date-asc': (a, b) => a.date.localeCompare(b.date),
      'amount-desc': (a, b) => Number(b.amount) - Number(a.amount),
      'amount-asc': (a, b) => Number(a.amount) - Number(b.amount),
    };
    return [...list].sort(sorters[sort]);
  }, [transactions, query, type, category, from, to, sort]);

  const income = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expenses = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const hasFilters = query || type !== 'all' || category !== 'all' || from || to;

  function resetFilters() {
    setQuery(''); setType('all'); setCategory('all'); setFrom(''); setTo(''); setSort('date-desc');
  }

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    await onImportCSV(file);
    event.target.value = '';
  }

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1>Transactions</h1>
          <p>Search, filter and manage your income and expenses</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn-secondary" onClick={onExportCSV} title="Export all transactions as CSV">
            <Icon name="download" size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()} title="Import transactions from CSV">
            <Icon name="upload" size={16} /> Import
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
          <button type="button" className="btn btn-primary" onClick={onAdd}>
            <Icon name="plus" size={17} /> Add transaction
          </button>
        </div>
      </div>

      <section className="card filter-card">
        <div className="filters">
          <div className="search-field">
            <Icon name="search" size={16} />
            <input type="search" placeholder="Search category, note or amount…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search transactions" />
          </div>
          <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {categories.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" title="From date" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" title="To date" />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort transactions">
            <option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option>
            <option value="amount-desc">Highest amount</option>
            <option value="amount-asc">Lowest amount</option>
          </select>
          {hasFilters && <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>Clear</button>}
        </div>
        <div className="filter-summary">
          <span>{filtered.length} of {transactions.length} transactions</span>
          <span><b className="income-text">+{formatMoney(income, currency)}</b> income · <b className="expense-text">−{formatMoney(expenses, currency)}</b> expenses</span>
        </div>
      </section>

      <section className="card table-card">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Icon name="transactions" size={24} /></div>
            <h3>{hasFilters ? 'No matching transactions' : 'No transactions yet'}</h3>
            <p>{hasFilters ? 'Try adjusting your filters or search terms.' : 'Add your first transaction to start tracking your finances.'}</p>
            {hasFilters
              ? <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>Clear filters</button>
              : <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}><Icon name="plus" size={15} /> Add transaction</button>}
          </div>
        ) : (
          <div className="table-scroll">
            <table className="tx-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Note</th>
                  <th className="right">Amount</th>
                  <th className="right actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tx) => (
                  <tr key={tx.id}>
                    <td className="nowrap">{formatDate(tx.date)}</td>
                    <td>
                      <span className="category-cell">
                        <span className="cat-dot" style={{ background: colorForCategory(tx.category, categories) }} />
                        {tx.category}
                        <span className={`type-tag ${tx.type}`}>{tx.type}</span>
                      </span>
                    </td>
                    <td className="note-cell">{tx.note || '—'}</td>
                    <td className={`right nowrap tx-amount ${tx.type}`}>
                      {tx.type === 'income' ? '+' : '−'}{formatMoney(tx.amount, currency)}
                    </td>
                    <td className="right nowrap">
                      <button type="button" className="icon-btn" onClick={() => onEdit(tx)} aria-label={`Edit ${tx.category} transaction`} title="Edit">
                        <Icon name="edit" size={15} />
                      </button>
                      <button type="button" className="icon-btn danger" onClick={() => {
                        if (window.confirm('Delete this transaction?')) onDelete(tx.id);
                      }} aria-label={`Delete ${tx.category} transaction`} title="Delete">
                        <Icon name="trash" size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
