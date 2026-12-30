import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar.jsx';
import { Icon } from './components/Icons.jsx';
import { Dashboard } from './components/Dashboard.jsx';
import { TransactionsView } from './components/TransactionsView.jsx';
import { BudgetsView } from './components/BudgetsView.jsx';
import { SettingsView } from './components/SettingsView.jsx';
import { TransactionModal } from './components/TransactionModal.jsx';
import { BudgetModal } from './components/BudgetModal.jsx';
import { buildSummary } from './lib/analytics.js';
import { DataService, getSettings, saveSettings, checkApiHealth } from './lib/data.js';
import { transactionsToCSV, parseTransactionsCSV, downloadFile } from './lib/csv.js';
import {
  currentMonth, shiftMonth, formatMonth, generateSampleData,
  DEFAULT_CATEGORIES, STORAGE_KEYS,
} from './lib/defaults.js';

export default function App() {
  const [settings, setSettings] = useState(getSettings);
  const serviceRef = useRef(new DataService(getSettings().storageMode));
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState({});
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [recurring, setRecurring] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiHealth, setApiHealth] = useState(null);
  const [activeView, setActiveView] = useState('dashboard');
  const [month, setMonth] = useState(currentMonth);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [txModal, setTxModal] = useState(null); // null | { transaction? }
  const [budgetModal, setBudgetModal] = useState(null); // null | { category? }
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const notify = useCallback((message, tone = 'info') => {
    setToast({ message, tone });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await serviceRef.current.loadAll();
      setTransactions(data.transactions);
      setBudgets(data.budgets);
      setCategories(data.categories.length ? data.categories : DEFAULT_CATEGORIES);
      setRecurring(data.recurring || []);
    } catch (err) {
      notify(err.message || 'Could not load data', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const refreshHealth = useCallback(async () => {
    const health = await checkApiHealth();
    setApiHealth(health);
    return health;
  }, []);

  useEffect(() => {
    refresh();
    refreshHealth();
  }, [refresh, refreshHealth]);

  // Keep theme in sync with settings and OS preference
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings.theme]);

  // Cross-tab sync for local storage mode
  useEffect(() => {
    const onStorage = (event) => {
      if (!serviceRef.current.isApi && event.key?.startsWith('fintrack.')) refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  const summary = useMemo(
    () => buildSummary(transactions, budgets, month),
    [transactions, budgets, month]
  );

  async function updateSettings(patch) {
    if (patch.storageMode === 'api') {
      const health = await checkApiHealth();
      setApiHealth(health);
      if (!health) {
        notify('Express API is not running. Start `npm run dev:server` first.', 'error');
        return;
      }
    }
    const next = saveSettings(patch);
    setSettings(next);
    if (patch.storageMode) {
      serviceRef.current.setMode(patch.storageMode);
      setLoading(true);
      await refresh();
    }
  }

  async function handleSaveTransaction(data) {
    const service = serviceRef.current;
    try {
      if (txModal?.transaction) {
        await service.updateTransaction(txModal.transaction.id, data);
        notify('Transaction updated', 'success');
      } else {
        await service.createTransaction(data);
        notify('Transaction added', 'success');
      }
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not save transaction', 'error');
      throw err;
    }
  }

  async function handleDeleteTransaction(id) {
    try {
      await serviceRef.current.deleteTransaction(id);
      notify('Transaction deleted', 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not delete transaction', 'error');
    }
  }

  async function handleSaveBudget(category, amount) {
    try {
      await serviceRef.current.setBudget(category, amount);
      notify(`Budget for ${category} saved`, 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not save budget', 'error');
      throw err;
    }
  }

  async function handleDeleteBudget(category) {
    try {
      await serviceRef.current.deleteBudget(category);
      notify(`Budget for ${category} removed`, 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not remove budget', 'error');
    }
  }

  async function handleCreateCategory(data) {
    try {
      await serviceRef.current.createCategory(data);
      notify(`Category "${data.name}" added`, 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not add category', 'error');
      throw err;
    }
  }

  async function handleCreateRecurring(data) {
    try {
      await serviceRef.current.createRecurring(data);
      notify(`Recurring ${data.type} added`, 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not add recurring rule', 'error');
      throw err;
    }
  }

  async function handleDeleteRecurring(id) {
    try {
      await serviceRef.current.deleteRecurring(id);
      notify('Recurring rule removed', 'success');
      await refresh();
    } catch (err) {
      notify(err.message || 'Could not remove recurring rule', 'error');
    }
  }

  function handleExportCSV() {
    if (!transactions.length) return notify('No transactions to export', 'info');
    downloadFile(`fintrack-transactions-${currentMonth()}.csv`, transactionsToCSV(transactions), 'text/csv;charset=utf-8');
    notify('CSV exported', 'success');
  }

  async function handleImportCSV(file) {
    try {
      const text = await file.text();
      const { transactions: parsed, skipped } = parseTransactionsCSV(text);
      if (!parsed.length) return notify('No valid transactions found in CSV', 'error');
      const service = serviceRef.current;
      if (service.isApi) {
        for (const tx of parsed) {
          await service.createTransaction(tx);
        }
      } else {
        const key = STORAGE_KEYS.transactions;
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        localStorage.setItem(key, JSON.stringify([...parsed, ...existing]));
      }
      await refresh();
      notify(`Imported ${parsed.length} transactions${skipped ? ` (${skipped} rows skipped)` : ''}`, 'success');
    } catch (err) {
      notify(`Import failed: ${err.message}`, 'error');
    }
  }

  function handleExportJSON() {
    downloadFile(
      `fintrack-backup-${currentMonth()}.json`,
      JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), transactions, budgets, categories }, null, 2),
      'application/json'
    );
    notify('JSON backup exported', 'success');
  }

  async function handleImportJSON(file) {
    if (!window.confirm('Importing a backup replaces all current transactions and budgets. Continue?')) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.transactions)) throw new Error('Invalid backup file');
      await serviceRef.current.replaceAll({
        transactions: data.transactions,
        budgets: data.budgets || {},
        recurring: data.recurring || [],
      });
      await refresh();
      notify(`Restored ${data.transactions.length} transactions`, 'success');
    } catch (err) {
      notify(`Restore failed: ${err.message}`, 'error');
    }
  }

  async function handleLoadSample() {
    if (!window.confirm('Load sample data? This replaces your current transactions and budgets.')) return;
    try {
      const sample = generateSampleData();
      await serviceRef.current.replaceAll(sample);
      await refresh();
      notify('Sample data loaded', 'success');
    } catch (err) {
      notify(err.message || 'Could not load sample data', 'error');
    }
  }

  async function handleClearAll() {
    if (!window.confirm('Delete ALL transactions and budgets? This cannot be undone.')) return;
    try {
      await serviceRef.current.clearAll();
      await refresh();
      notify('All data cleared', 'success');
    } catch (err) {
      notify(err.message || 'Could not clear data', 'error');
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        active={activeView}
        onSelect={setActiveView}
        storageMode={settings.storageMode}
        apiDriver={apiHealth?.driver}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn mobile-only" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
              <Icon name="menu" size={20} />
            </button>
            <div className="month-picker">
              <button type="button" className="icon-btn" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month">
                <Icon name="chevronLeft" size={17} />
              </button>
              <strong>{formatMonth(month)}</strong>
              <button type="button" className="icon-btn" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month">
                <Icon name="chevronRight" size={17} />
              </button>
              {month !== currentMonth() && (
                <button type="button" className="link-btn" onClick={() => setMonth(currentMonth())}>Today</button>
              )}
            </div>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="icon-btn"
              onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
              aria-label="Toggle light or dark theme"
              title="Toggle theme"
            >
              <Icon name={settings.theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <button type="button" className="btn btn-primary btn-sm topbar-add" onClick={() => setTxModal({})}>
              <Icon name="plus" size={16} /> Add
            </button>
          </div>
        </header>

        <main className="content">
          {loading ? (
            <div className="loading-state"><div className="spinner" /><p>Loading your finances…</p></div>
          ) : (
            <>
              {activeView === 'dashboard' && (
                <Dashboard
                  summary={summary}
                  transactions={transactions}
                  categories={categories}
                  budgets={budgets}
                  recurring={recurring}
                  currency={settings.currency}
                  month={month}
                  onAddTransaction={() => setTxModal({})}
                  onNavigate={setActiveView}
                  onEditTransaction={(transaction) => setTxModal({ transaction })}
                />
              )}
              {activeView === 'transactions' && (
                <TransactionsView
                  transactions={transactions}
                  categories={categories}
                  currency={settings.currency}
                  onAdd={() => setTxModal({})}
                  onEdit={(transaction) => setTxModal({ transaction })}
                  onDelete={handleDeleteTransaction}
                  onExportCSV={handleExportCSV}
                  onImportCSV={handleImportCSV}
                />
              )}
              {activeView === 'budgets' && (
                <BudgetsView
                  summary={summary}
                  categories={categories}
                  currency={settings.currency}
                  month={month}
                  onAddBudget={() => setBudgetModal({})}
                  onEditBudget={(category) => setBudgetModal({ category })}
                />
              )}
              {activeView === 'settings' && (
                <SettingsView
                  settings={settings}
                  onUpdateSettings={updateSettings}
                  apiHealth={apiHealth}
                  onRefreshHealth={refreshHealth}
                  onExportCSV={handleExportCSV}
                  onExportJSON={handleExportJSON}
                  onImportJSON={handleImportJSON}
                  onLoadSample={handleLoadSample}
                  onClearAll={handleClearAll}
                  categories={categories}
                  onCreateCategory={handleCreateCategory}
                  recurring={recurring}
                  onCreateRecurring={handleCreateRecurring}
                  onDeleteRecurring={handleDeleteRecurring}
                />
              )}
            </>
          )}
        </main>
      </div>

      {txModal && (
        <TransactionModal
          transaction={txModal.transaction}
          categories={categories}
          currency={settings.currency}
          onSave={handleSaveTransaction}
          onDelete={handleDeleteTransaction}
          onClose={() => setTxModal(null)}
        />
      )}

      {budgetModal && (
        <BudgetModal
          category={budgetModal.category}
          expenseCategories={categories.filter((c) => c.type === 'expense')}
          budgets={budgets}
          currency={settings.currency}
          onSave={handleSaveBudget}
          onDelete={handleDeleteBudget}
          onClose={() => setBudgetModal(null)}
        />
      )}

      {toast && (
        <div className={`toast ${toast.tone}`} role="status" aria-live="polite">
          <Icon name={toast.tone === 'error' ? 'alert' : 'check'} size={16} />
          <span>{toast.message}</span>
          <button type="button" className="icon-btn" onClick={() => setToast(null)} aria-label="Dismiss">
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
