import { useState } from 'react';
import { Modal } from './Modal.jsx';
import { Icon } from './Icons.jsx';

export function BudgetModal({ category, expenseCategories, budgets, currency, onSave, onDelete, onClose }) {
  const editing = Boolean(category);
  const available = expenseCategories.filter(
    (c) => !editing && budgets[c.name] === undefined
  );
  const [name, setName] = useState(category || available[0]?.name || expenseCategories[0]?.name || '');
  const [amount, setAmount] = useState(editing ? String(budgets[category]) : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      setError('Enter a budget of 0 or more.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave(name, Math.round(value * 100) / 100);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save budget.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Remove the budget for ${name}?`)) return;
    setSaving(true);
    try {
      await onDelete(name);
      onClose();
    } catch (err) {
      setError(err.message || 'Could not remove budget.');
      setSaving(false);
    }
  }

  return (
    <Modal
      title={editing ? `Edit ${name} budget` : 'Set a monthly budget'}
      subtitle="Budgets reset automatically each month"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="form">
        <div className="field">
          <label htmlFor="budget-category">Category</label>
          <select
            id="budget-category"
            value={name}
            disabled={editing}
            onChange={(e) => setName(e.target.value)}
          >
            {editing && <option value={name}>{name}</option>}
            {!editing && available.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="budget-amount">Monthly limit ({currency})</label>
          <input
            id="budget-amount"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          {editing && (
            <button type="button" className="btn btn-danger-ghost" onClick={handleDelete} disabled={saving}>
              <Icon name="trash" size={16} /> Remove
            </button>
          )}
          <div className="spacer" />
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save budget'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
