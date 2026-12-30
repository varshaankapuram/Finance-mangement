import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from './components/Sidebar.jsx';
import { Icon } from './components/Icons.jsx';
import { Dashboard } from './components/Dashboard.jsx';
import { TransactionsView } from './components/TransactionsView.jsx';
import { BudgetsView } from './components/BudgetsView.jsx';
import { SettingsView } from './components/SettingsView.jsx';
import { TransactionModal } from './components/TransactionModal.jsx';
import { BudgetModal } from './components/BudgetModal.jsx';
import { AuthView } from './components/AuthView.jsx';
import { buildSummary } from './lib/analytics.js';
import {
  AuthError,
  DataService,
  checkApiHealth,
  clearAuthSession,
  fetchCurrentUser,
  getAuthToken,
  getCachedUser,
  getSettings,
  loginAccount,
  logoutAccount,
  registerAccount,
  saveSettings,
} from './lib/data.js';
import { transactionsToCSV, parseTransactionsCSV, downloadFile } from './lib/csv.js';
import {
  currentMonth, shiftMonth, formatMonth, generateSampleData,
  DEFAULT_CATEGORIES, STORAGE_KEYS,
} from './lib/defaults.js';

export default function App() {
  const [settings, setSettings] = useState(getSettings);
  const serviceRef = useRef(new DataService(getSettings().storageMode));
  const [user, setUser] = useState(getCachedUser);
  const [authReady, setAuthReady] = useState(!serviceRef.current.isApi);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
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

  const handleAuthExpired = useCallback((message) => {
    clearAuthSession();
    setUser(null);
    setTransactions([]);
    setBudgets({});
    setCategories(DEFAULT_CATEGORIES);
    setRecurring([]);
    setAuthError(message || 'Session expired. Please sign in again.');
    setAuthReady(true);
    setLoading(false);
  }, []);

  const handleActionError = useCallback((err) => {
    if (err instanceof AuthError) {
      handleAuthExpired(err.message);
      return;
    }
    notify(err.message || 'Something went wrong', 'error');
  }, [handleAuthExpired, notify]);

  const refresh = useCallback(async () => {
    if (serviceRef.current.isApi && !getAuthToken()) {
      setLoading(false);
      setAuthReady(true);
      return;
    }
    try {
      const data = await serviceRef.current.loadAll();
      setTransactions(data.transactions);
      setBudgets(data.budgets);
      setCategories(data.categories.length ? data.categories : DEFAULT_CATEGORIES);
      setRecurring(data.recurring || []);
      setAuthError('');
    } catch (err) {
      if (err instanceof AuthError) {
        handleAuthExpired(err.message);
        return;
      }
      notify(err.message || 'Could not load data', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, handleAuthExpired]);

  const refreshHealth = useCallback(async () => {
    const health = await checkApiHealth();
    setApiHealth(health);
    return health;
  }, []);

  // Restore API session on load.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!serviceRef.current.isApi) {
        setAuthReady(true);
        return;
      }
      const token = getAuthToken();
      if (!token) {
        if (!cancelled) { setUser(null); setAuthReady(true); setLoading(false); }
        return;
      }
      try {
        const me = await fetchCurrentUser();
        if (!cancelled) {
          setUser(me);
          setAuthError('');
        }
      } catch (err) {
        if (!cancelled) {
          setUser(null);
          setAuthError(err instanceof AuthError ? err.message : 'Could not reach the server. Check your connection and try again.');
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (serviceRef.current.isApi && !user) { setLoading(false); return; }
    refresh();
    refreshHealth();
  }, [authReady, user, refresh, refreshHealth]);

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
        notify('Server API is not reachable. Start it locally or set VITE_API_URL to your deployed API.', 'error');
        return;
      }
    }
    const next = saveSettings(patch);
    setSettings(next);
    if (patch.storageMode) {
      serviceRef.current.setMode(patch.storageMode);
      setAuthError('');
      setLoading(true);
      if (patch.storageMode === 'local') {
        setAuthReady(true);
        await refresh();
      } else {
        const token = getAuthToken();
        if (!token) {
          setUser(null);
          setAuthReady(true);
          setLoading(false);
        } else {
          try {
            const me = await fetchCurrentUser();
            setUser(me);
            setAuthReady(true);
          } catch (err) {
            handleAuthExpired(err instanceof AuthError ? err.message : 'Please sign in.');
          }
        }
      }
    }
  }

  async function handleLogin(credentials) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const data = await loginAccount(credentials);
      saveSettings({ storageMode: 'api' });
      setSettings(getSettings());
      serviceRef.current.setMode('api');
      setUser(data.user);
      setAuthReady(true);
      setLoading(true);
      await refresh();
      notify(`Welcome back, ${data.user.name.split(' ')[0] || 'there'}!`, 'success');
    } catch (err) {
      setAuthError(err.message || 'Could not sign in.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleRegister(payload) {
    setAuthBusy(true);
    setAuthError('');
    try {
      const data = await registerAccount(payload);
      saveSettings({ storageMode: 'api' });
      setSettings(getSettings());
      serviceRef.current.setMode('api');
      setUser(data.user);
      setAuthReady(true);
      setLoading(true);
      await refresh();
      notify('Account created. Your data will sync to your profile.', 'success');
    } catch (err) {
      setAuthError(err.message || 'Could not create account.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    await logoutAccount();
    setUser(null);
    setTransactions([]);
    setBudgets({});
    setCategories(DEFAULT_CATEGORIES);
    setRecurring([]);
    setAuthError('');
    notify('Signed out.', 'success');
  }

  async function handleUseLocalMode() {
    saveSettings({ storageMode: 'local' });
    setSettings(getSettings());
    serviceRef.current.setMode('local');
    setUser(null);
    setAuthError('');
    setAuthReady(true);
    setLoading(true);
    await refresh();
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
      handleActionError(err);
      throw err;
    }
  }

  async function handleDeleteTransaction(id) {
    try {
      await serviceRef.current.deleteTransaction(id);
      notify('Transaction deleted', 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
    }
  }

  async function handleSaveBudget(category, amount) {
    try {
      await serviceRef.current.setBudget(category, amount);
      notify(`Budget for ${category} saved`, 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
      throw err;
    }
  }

  async function handleDeleteBudget(category) {
    try {
      await serviceRef.current.deleteBudget(category);
      notify(`Budget for ${category} removed`, 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
    }
  }

  async function handleCreateCategory(data) {
    try {
      await serviceRef.current.createCategory(data);
      notify(`Category "${data.name}" added`, 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
      throw err;
    }
  }

  async function handleCreateRecurring(data) {
    try {
      await serviceRef.current.createRecurring(data);
      notify(`Recurring ${data.type} added`, 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
      throw err;
    }
  }

  async function handleDeleteRecurring(id) {
    try {
      await serviceRef.current.deleteRecurring(id);
      notify('Recurring rule removed', 'success');
      await refresh();
    } catch (err) {
      handleActionError(err);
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
      handleActionError(err);
    }
  }

  function handleExportJSON() {
    downloadFile(
      `fintrack-backup-${currentMonth()}.json`,
      JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), transactions, budgets, categories, recurring }, null, 2),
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
      handleActionError(err);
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
      handleActionError(err);
    }
  }

  async function handleClearAll() {
    if (!window.confirm('Delete ALL transactions and budgets? This cannot be undone.')) return;
    try {
      await serviceRef.current.clearAll();
      await refresh();
      notify('All data cleared', 'success');
    } catch (err) {
      handleActionError(err);
    }
  }

  if (!authReady) {
    return (
      <div className="app-shell auth-loading">
        <div className="loading-state"><div className="spinner" /><p>Loading…</p></div>
      </div>
    );
  }

  if (settings.storageMode === 'api' && !user) {
    return (
      <div className="app-shell auth-page">
        <AuthView
          onLogin={handleLogin}
          onRegister={handleRegister}
          onUseLocal={handleUseLocalMode}
          error={authError}
          busy={authBusy}
        />
        {toast && (
          <div className={`toast ${toast.tone}`} role="status" aria-live="polite">
            <Icon name={toast.tone === 'error' ? 'alert' : 'check'} size={16} />
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    );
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
            {settings.storageMode === 'api' && user && (
              <div className="user-chip" title={user.email}>
                <span className="user-avatar">{(user.name || user.email || '?').slice(0, 1).toUpperCase()}</span>
                <span className="user-name">{user.name.split(' ')[0]}</span>
                <button type="button" className="link-btn" onClick={handleLogout}>Sign out</button>
              </div>
            )}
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
                  user={user}
                  onUpdateSettings={updateSettings}
                  onSignOut={handleLogout}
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
