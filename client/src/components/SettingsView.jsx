import { useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import { CURRENCIES } from '../lib/defaults.js';

export function SettingsView({
  settings, user, onUpdateSettings, onRefreshHealth, onSignOut, apiHealth,
  onExportCSV, onExportJSON, onImportJSON, onLoadSample, onClearAll,
  categories, onCreateCategory, recurring, onCreateRecurring, onDeleteRecurring,
}) {
  const jsonFileRef = useRef(null);
  const [newCategory, setNewCategory] = useState({ name: '', type: 'expense', color: '#6366f1' });
  const [catError, setCatError] = useState('');
  const [recForm, setRecForm] = useState({ type: 'expense', amount: '', category: '', day: '1', note: '' });
  const [recError, setRecError] = useState('');

  async function handleJSONFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    await onImportJSON(file);
    event.target.value = '';
  }

  async function handleAddCategory(event) {
    event.preventDefault();
    setCatError('');
    try {
      await onCreateCategory({
        name: newCategory.name.trim(),
        type: newCategory.type,
        color: newCategory.color,
      });
      setNewCategory({ name: '', type: 'expense', color: '#6366f1' });
    } catch (err) {
      setCatError(err.message || 'Could not add category');
    }
  }

  const recCategories = categories.filter((c) => c.type === recForm.type);
  const recCategory = recCategories.some((c) => c.name === recForm.category)
    ? recForm.category
    : recCategories[0]?.name || '';

  async function handleAddRecurring(event) {
    event.preventDefault();
    setRecError('');
    const amount = Number(recForm.amount);
    const day = Number(recForm.day);
    if (!Number.isFinite(amount) || amount <= 0) return setRecError('Enter an amount greater than 0.');
    if (!Number.isInteger(day) || day < 1 || day > 28) return setRecError('Choose a day from 1 to 28.');
    if (!recCategory) return setRecError('Add a category first.');
    try {
      await onCreateRecurring({ type: recForm.type, amount, category: recCategory, day, note: recForm.note.trim() });
      setRecForm({ type: recForm.type, amount: '', category: '', day: '1', note: '' });
    } catch (err) {
      setRecError(err.message || 'Could not add recurring rule');
    }
  }

  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Preferences, data storage and backups</p>
        </div>
      </div>

      {user && settings.storageMode === 'api' && (
        <section className="card settings-section">
          <div className="section-head"><h2>Profile</h2><p>Signed in — your data is saved to your account</p></div>
          <div className="profile-row">
            <span className="user-avatar lg">{(user.name || user.email || '?').slice(0, 1).toUpperCase()}</span>
            <div className="profile-info">
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onSignOut}>Sign out</button>
          </div>
        </section>
      )}

      <section className="card settings-section">
        <div className="section-head"><h2>Storage</h2><p>Choose where your financial data lives</p></div>
        <div className="storage-options">
          <button
            type="button"
            className={`storage-option ${settings.storageMode === 'local' ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ storageMode: 'local' })}
          >
            <span className="storage-option-icon"><Icon name="wallet" size={20} /></span>
            <span><strong>Local storage</strong><small>Private, offline, saved in this browser only</small></span>
            {settings.storageMode === 'local' && <Icon name="check" size={18} className="selected-check" />}
          </button>
          <button
            type="button"
            className={`storage-option ${settings.storageMode === 'api' ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ storageMode: 'api' })}
          >
            <span className="storage-option-icon"><Icon name="database" size={20} /></span>
            <span><strong>Sign in to server</strong><small>Save to your profile and access from any device</small></span>
            {settings.storageMode === 'api' && <Icon name="check" size={18} className="selected-check" />}
          </button>
        </div>
        <div className="api-status">
          <span className={`status-dot ${apiHealth ? 'online' : 'offline'}`} />
          <span>
            {apiHealth
              ? `API reachable (${apiHealth.driver === 'mysql' ? 'MySQL' : 'JSON file'} store)`
              : 'Server API not detected — start `npm run dev:server` locally or configure VITE_API_URL'}
          </span>
          <button type="button" className="link-btn" onClick={onRefreshHealth}>Recheck</button>
        </div>
      </section>

      <section className="card settings-section">
        <div className="section-head"><h2>Display</h2><p>Currency and appearance</p></div>
        <div className="settings-row">
          <div>
            <strong>Currency</strong>
            <small>Used to format all amounts</small>
          </div>
          <select value={settings.currency} onChange={(e) => onUpdateSettings({ currency: e.target.value })} aria-label="Currency">
            {Object.values(CURRENCIES).map((c) => (
              <option key={c.code} value={c.code}>{c.symbol} {c.code}</option>
            ))}
          </select>
        </div>
        <div className="settings-row">
          <div>
            <strong>Theme</strong>
            <small>Follow system preference or pick one</small>
          </div>
          <div className="segmented">
            {['light', 'dark', 'system'].map((theme) => (
              <button key={theme} type="button" className={settings.theme === theme ? 'active' : ''} onClick={() => onUpdateSettings({ theme })}>
                {theme[0].toUpperCase() + theme.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card settings-section">
        <div className="section-head"><h2>Data & backups</h2><p>Export, import or reset your data</p></div>
        <div className="action-grid">
          <button type="button" className="btn btn-secondary" onClick={onExportCSV}><Icon name="download" size={16} /> Export CSV</button>
          <button type="button" className="btn btn-secondary" onClick={onExportJSON}><Icon name="download" size={16} /> Export JSON backup</button>
          <button type="button" className="btn btn-secondary" onClick={() => jsonFileRef.current?.click()}><Icon name="upload" size={16} /> Import JSON backup</button>
          <button type="button" className="btn btn-secondary" onClick={onLoadSample}><Icon name="piggy" size={16} /> Load sample data</button>
          <input ref={jsonFileRef} type="file" accept=".json,application/json" hidden onChange={handleJSONFile} />
          <button type="button" className="btn btn-danger-ghost" onClick={onClearAll}><Icon name="trash" size={16} /> Clear all data</button>
        </div>
        <p className="help-text">Importing a backup replaces current transactions and budgets. Loading sample data also replaces current data.</p>
      </section>

      <section className="card settings-section">
        <div className="section-head"><h2>Recurring rules</h2><p>Expected monthly income and bills used for your cash-flow forecast</p></div>
        {recurring.length > 0 && (
          <ul className="recurring-list">
            {recurring.map((rule) => (
              <li key={rule.id}>
                <span className={`type-tag ${rule.type}`}>{rule.type}</span>
                <strong>{rule.category}</strong>
                <small>Day {rule.day}{rule.note ? ` · ${rule.note}` : ''}</small>
                <span className={`recurring-amount ${rule.type}`}>
                  {rule.type === 'income' ? '+' : '−'}{settings.currency} {Number(rule.amount).toFixed(2)}
                </span>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => { if (window.confirm('Remove this recurring rule?')) onDeleteRecurring(rule.id); }}
                  aria-label={`Remove ${rule.category} recurring rule`}
                  title="Remove rule"
                >
                  <Icon name="trash" size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="recurring-form" onSubmit={handleAddRecurring}>
          <select
            value={recForm.type}
            onChange={(e) => setRecForm({ ...recForm, type: e.target.value, category: '' })}
            aria-label="Recurring type"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          <select
            value={recCategory}
            onChange={(e) => setRecForm({ ...recForm, category: e.target.value })}
            aria-label="Recurring category"
          >
            {recCategories.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <input type="number" min="0.01" step="0.01" placeholder="Amount" value={recForm.amount} onChange={(e) => setRecForm({ ...recForm, amount: e.target.value })} aria-label="Recurring amount" required />
          <input type="number" min="1" max="28" step="1" placeholder="Day" value={recForm.day} onChange={(e) => setRecForm({ ...recForm, day: e.target.value })} aria-label="Day of month" required />
          <input type="text" maxLength="255" placeholder="Note (optional)" value={recForm.note} onChange={(e) => setRecForm({ ...recForm, note: e.target.value })} aria-label="Recurring note" />
          <button type="submit" className="btn btn-primary btn-sm"><Icon name="plus" size={15} /> Add rule</button>
        </form>
        {recError && <p className="form-error" role="alert">{recError}</p>}
      </section>

      <section className="card settings-section">
        <div className="section-head"><h2>Categories</h2><p>{categories.length} categories available</p></div>
        <div className="category-chips">
          {categories.map((c) => (
            <span key={c.name} className="category-chip">
              <span className="cat-dot" style={{ background: c.color }} />{c.name}
              <small>{c.type}</small>
            </span>
          ))}
        </div>
        <form className="category-form" onSubmit={handleAddCategory}>
          <input type="text" placeholder="New category name" maxLength="64" value={newCategory.name} onChange={(e) => setNewCategory({ ...newCategory, name: e.target.value })} required />
          <select value={newCategory.type} onChange={(e) => setNewCategory({ ...newCategory, type: e.target.value })} aria-label="Category type">
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>
          <input type="color" value={newCategory.color} onChange={(e) => setNewCategory({ ...newCategory, color: e.target.value })} aria-label="Category color" />
          <button type="submit" className="btn btn-primary btn-sm"><Icon name="plus" size={15} /> Add</button>
        </form>
        {catError && <p className="form-error" role="alert">{catError}</p>}
      </section>
    </div>
  );
}
