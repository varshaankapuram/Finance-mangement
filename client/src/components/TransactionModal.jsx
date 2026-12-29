import { useState } from 'react';
import { Modal } from './Modal.jsx';
import { Icon } from './Icons.jsx';
import { todayISO } from '../lib/defaults.js';

export function TransactionModal({ transaction, categories, currency, onSave, onDelete, onClose }) {
  const editing = Boolean(transaction);
  const [type, setType] = useState(transaction?.type || 'expense');
  const [amount, setAmount] = useState(transaction ? String(transaction.amount) : '');
  const [category, setCategory] = useState(transaction?.category || '');
  const [date, setDate] = useState(transaction?.date || todayISO());
  const [note, setNote] = useState(transaction?.note || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const typeCategories = categories.filter((c) => c.type === type);
  const effectiveCategory = typeCategories.some((c) => c.name === category)
    ? category
    : typeCategories[0]?.name || 'Other';

  function switchType(next) {
    setType(next);
    setCategory('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    if (!date) {
      setError('Choose a date.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({
        type,
        amount: Math.round(value * 100) / 100,
        category: effectiveCategory,
        date,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editing || !window.confirm('Delete this transaction?')) return;
    setSaving(true);
    try {
      await onDelete(transaction.id);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not delete transaction.');
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? 'Edit transaction' : 'Add transaction'}
      subtitle={editing ? 'Update the details below' : 'Record income or an expense'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="form">
        <div className="type-toggle" role="group" aria-label="Transaction type">
          <button type="button" className={`type-option expense ${type === 'expense' ? 'active' : ''}`} onClick={() => switchType('expense')}>
            <Icon name="arrowUp" size={16} /> Expense
          </button>
          <button type="button" className={`type-option income ${type === 'income' ? 'active' : ''}`} onClick={() => switchType('income')}>
            <Icon name="arrowDown" size={16} /> Income
          </button>
        </div>

        <div className="field">
          <label htmlFor="tx-amount">Amount ({currency})</label>
          <input
            id="tx-amount"
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="tx-category">Category</label>
            <select id="tx-category" value={effectiveCategory} onChange={(e) => setCategory(e.target.value)}>
              {typeCategories.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tx-date">Date</label>
            <input id="tx-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>

        <div className="field">
          <label htmlFor="tx-note">Note <span className="optional">(optional)</span></label>
          <input id="tx-note" type="text" maxLength="255" placeholder="e.g. Weekly groceries" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          {editing && (
            <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={saving}>
              <Icon name="trash" size={16} /> Delete
            </button>
          )}
          <div className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Add transaction'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
