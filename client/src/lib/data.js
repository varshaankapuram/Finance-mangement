import { STORAGE_KEYS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './defaults.js';

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...readJSON(STORAGE_KEYS.settings, {}) };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  writeJSON(STORAGE_KEYS.settings, next);
  return next;
}

export function getAuthToken() {
  return localStorage.getItem(STORAGE_KEYS.authToken) || '';
}

export function setAuthToken(token) {
  if (token) localStorage.setItem(STORAGE_KEYS.authToken, token);
  else localStorage.removeItem(STORAGE_KEYS.authToken);
}

export function clearAuthSession() {
  localStorage.removeItem(STORAGE_KEYS.authToken);
  localStorage.removeItem(STORAGE_KEYS.authUser);
}

export function getCachedUser() {
  return readJSON(STORAGE_KEYS.authUser, null);
}

export function setCachedUser(user) {
  if (user) writeJSON(STORAGE_KEYS.authUser, user);
  else localStorage.removeItem(STORAGE_KEYS.authUser);
}

export class AuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthError';
    this.status = 401;
  }
}

async function apiRequest(path, options = {}, token = getAuthToken()) {
  const base = import.meta.env.VITE_API_URL || '';
  let response;
  try {
    response = await fetch(`${base}/api${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection or the API URL, then try again.');
  }
  if (response.status === 204) return null;
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (response.status === 401) {
    throw new AuthError(body?.error || 'Session expired. Please sign in again.');
  }
  if (!response.ok) {
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return body;
}

export async function checkApiHealth() {
  try {
    const health = await apiRequest('/health');
    return health?.ok ? health : null;
  } catch {
    return null;
  }
}

export async function registerAccount(payload) {
  const data = await apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(payload) }, '');
  setAuthToken(data.token);
  setCachedUser(data.user);
  return data;
}

export async function loginAccount(payload) {
  const data = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(payload) }, '');
  setAuthToken(data.token);
  setCachedUser(data.user);
  return data;
}

export async function fetchCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const data = await apiRequest('/auth/me', {}, token);
    setCachedUser(data.user);
    return data.user;
  } catch (err) {
    if (err instanceof AuthError) clearAuthSession();
    throw err;
  }
}

export async function logoutAccount() {
  const token = getAuthToken();
  try {
    if (token) await apiRequest('/auth/logout', { method: 'POST' }, token);
  } catch {
    // Ignore network/logout errors; local session is cleared below.
  } finally {
    clearAuthSession();
  }
}

export class DataService {
  constructor(mode = getSettings().storageMode) {
    this.mode = mode;
  }

  get isApi() {
    return this.mode === 'api';
  }

  setMode(mode) {
    this.mode = mode === 'api' ? 'api' : 'local';
    saveSettings({ storageMode: this.mode });
  }

  async loadAll() {
    if (this.isApi) {
      const [txRes, budgetRes, catRes, recRes] = await Promise.all([
        apiRequest('/transactions'),
        apiRequest('/budgets'),
        apiRequest('/categories'),
        apiRequest('/recurring'),
      ]);
      return {
        transactions: txRes.transactions,
        budgets: budgetRes.budgets,
        categories: catRes.categories.length ? catRes.categories : DEFAULT_CATEGORIES,
        recurring: recRes.recurring,
      };
    }
    return {
      transactions: readJSON(STORAGE_KEYS.transactions, []),
      budgets: readJSON(STORAGE_KEYS.budgets, {}),
      categories: readJSON(STORAGE_KEYS.categories, DEFAULT_CATEGORIES),
      recurring: readJSON(STORAGE_KEYS.recurring, []),
    };
  }

  async createTransaction(data) {
    const payload = {
      type: data.type,
      amount: Number(data.amount),
      category: data.category,
      date: data.date,
      note: data.note || '',
    };
    if (this.isApi) return (await apiRequest('/transactions', { method: 'POST', body: JSON.stringify(payload) })).transaction;
    const tx = { id: uid(), ...payload, createdAt: new Date().toISOString() };
    const list = readJSON(STORAGE_KEYS.transactions, []);
    writeJSON(STORAGE_KEYS.transactions, [tx, ...list]);
    return tx;
  }

  async updateTransaction(id, data) {
    const payload = {
      type: data.type,
      amount: Number(data.amount),
      category: data.category,
      date: data.date,
      note: data.note || '',
    };
    if (this.isApi) return (await apiRequest(`/transactions/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) })).transaction;
    const list = readJSON(STORAGE_KEYS.transactions, []);
    const index = list.findIndex((t) => t.id === id);
    if (index === -1) throw new Error('Transaction not found');
    const updated = { ...list[index], ...payload };
    list[index] = updated;
    writeJSON(STORAGE_KEYS.transactions, list);
    return updated;
  }

  async deleteTransaction(id) {
    if (this.isApi) return apiRequest(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const list = readJSON(STORAGE_KEYS.transactions, []);
    writeJSON(STORAGE_KEYS.transactions, list.filter((t) => t.id !== id));
    return null;
  }

  async setBudget(category, amount) {
    const value = Math.round(Number(amount) * 100) / 100;
    if (this.isApi) {
      return (await apiRequest(`/budgets/${encodeURIComponent(category)}`, {
        method: 'PUT',
        body: JSON.stringify({ amount: value }),
      })).budget;
    }
    const budgets = readJSON(STORAGE_KEYS.budgets, {});
    budgets[category] = value;
    writeJSON(STORAGE_KEYS.budgets, budgets);
    return { category, amount: value };
  }

  async deleteBudget(category) {
    if (this.isApi) return apiRequest(`/budgets/${encodeURIComponent(category)}`, { method: 'DELETE' });
    const budgets = readJSON(STORAGE_KEYS.budgets, {});
    delete budgets[category];
    writeJSON(STORAGE_KEYS.budgets, budgets);
    return null;
  }

  async createCategory(data) {
    if (this.isApi) {
      return (await apiRequest('/categories', { method: 'POST', body: JSON.stringify(data) })).category;
    }
    const categories = readJSON(STORAGE_KEYS.categories, DEFAULT_CATEGORIES);
    if (categories.some((c) => c.name.toLowerCase() === data.name.toLowerCase())) {
      throw new Error('Category already exists');
    }
    const next = [...categories, data];
    writeJSON(STORAGE_KEYS.categories, next);
    return data;
  }

  async createRecurring(data) {
    const payload = {
      type: data.type,
      amount: Number(data.amount),
      category: data.category,
      day: Number(data.day),
      note: data.note || '',
    };
    if (this.isApi) return (await apiRequest('/recurring', { method: 'POST', body: JSON.stringify(payload) })).recurring;
    const rule = { id: uid(), ...payload, createdAt: new Date().toISOString() };
    const list = readJSON(STORAGE_KEYS.recurring, []);
    writeJSON(STORAGE_KEYS.recurring, [...list, rule]);
    return rule;
  }

  async deleteRecurring(id) {
    if (this.isApi) return apiRequest(`/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const list = readJSON(STORAGE_KEYS.recurring, []);
    writeJSON(STORAGE_KEYS.recurring, list.filter((r) => r.id !== id));
    return null;
  }

  async replaceAll({ transactions, budgets, recurring }) {
    if (this.isApi) {
      // Remove existing transactions then insert the imported set
      const existing = await apiRequest('/transactions');
      for (const tx of existing.transactions) {
        await apiRequest(`/transactions/${encodeURIComponent(tx.id)}`, { method: 'DELETE' });
      }
      for (const tx of transactions) {
        await apiRequest('/transactions', {
          method: 'POST',
          body: JSON.stringify({
            type: tx.type, amount: Number(tx.amount), category: tx.category,
            date: tx.date, note: tx.note || '',
          }),
        });
      }
      const currentBudgets = await apiRequest('/budgets');
      for (const category of Object.keys(currentBudgets.budgets)) {
        await apiRequest(`/budgets/${encodeURIComponent(category)}`, { method: 'DELETE' });
      }
      for (const [category, amount] of Object.entries(budgets || {})) {
        await apiRequest(`/budgets/${encodeURIComponent(category)}`, {
          method: 'PUT', body: JSON.stringify({ amount: Number(amount) }),
        });
      }
      const currentRecurring = await apiRequest('/recurring');
      for (const rule of currentRecurring.recurring) {
        await apiRequest(`/recurring/${encodeURIComponent(rule.id)}`, { method: 'DELETE' });
      }
      for (const rule of recurring || []) {
        await apiRequest('/recurring', {
          method: 'POST',
          body: JSON.stringify({
            type: rule.type, amount: Number(rule.amount), category: rule.category,
            day: Number(rule.day), note: rule.note || '',
          }),
        });
      }
      return;
    }
    writeJSON(STORAGE_KEYS.transactions, transactions);
    writeJSON(STORAGE_KEYS.budgets, budgets || {});
    writeJSON(STORAGE_KEYS.recurring, recurring || []);
  }

  async clearAll() {
    return this.replaceAll({ transactions: [], budgets: {}, recurring: [] });
  }
}
