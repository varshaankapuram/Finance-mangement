import { useRef, useState } from 'react';
import { Icon } from './Icons.jsx';
import { CURRENCIES } from '../lib/defaults.js';

export function SettingsView({
  settings, onUpdateSettings, apiHealth, onRefreshHealth,
  onExportCSV, onExportJSON, onImportJSON, onLoadSample, onClearAll,
  categories, onCreateCategory,
}) {
  const jsonFileRef = useRef(null);
  const [newCategory, setNewCategory] = useState({ name: '', type: 'expense', color: '#6366f1' });
  const [catError, setCatError] = useState('');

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

  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>Preferences, data storage and backups</p>
        </div>
      </div>

      <section className="card settings-section">
        <div className="section-head"><h2>Storage</h2><p>Choose where your financial data lives</p></div>
        <div className="storage-options">
          <button
            type="button"
            className={`storage-option ${settings.storageMode === 'local' ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ storageMode: 'local' })}
          >
            <span className="storage-option-icon"><Icon name="wallet" size={20} /></span>
            <span><strong>Local storage</strong><small>Private, offline, saved in this browser</small></span>
            {settings.storageMode === 'local' && <Icon name="check" size={18} className="selected-check" />}
          </button>
          <button
            type="button"
            className={`storage-option ${settings.storageMode === 'api' ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ storageMode: 'api' })}
          >
            <span className="storage-option-icon"><Icon name="database" size={20} /></span>
            <span><strong>Server API</strong><small>Express REST API with MySQL or JSON file store</small></span>
            {settings.storageMode === 'api' && <Icon name="check" size={18} className="selected-check" />}
          </button>
        </div>
        <div className="api-status">
          <span className={`status-dot ${apiHealth ? 'online' : 'offline'}`} />
          <span>
            {apiHealth
              ? `API reachable at /api (${apiHealth.driver === 'mysql' ? 'MySQL' : 'JSON file'} store)`
              : 'Express API not detected — start it with `npm run dev:server` to use Server mode'}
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
