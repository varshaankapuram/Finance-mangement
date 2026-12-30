export const STORAGE_KEYS = {
  transactions: 'fintrack.transactions.v1',
  budgets: 'fintrack.budgets.v1',
  categories: 'fintrack.categories.v1',
  recurring: 'fintrack.recurring.v1',
  settings: 'fintrack.settings.v1',
  authToken: 'fintrack.auth.token.v1',
  authUser: 'fintrack.auth.user.v1',
};

export const DEFAULT_CATEGORIES = [
  { name: 'Salary', type: 'income', color: '#10b981' },
  { name: 'Freelance', type: 'income', color: '#14b8a6' },
  { name: 'Investments', type: 'income', color: '#0ea5e9' },
  { name: 'Gifts', type: 'income', color: '#8b5cf6' },
  { name: 'Other Income', type: 'income', color: '#64748b' },
  { name: 'Housing', type: 'expense', color: '#6366f1' },
  { name: 'Groceries', type: 'expense', color: '#f59e0b' },
  { name: 'Dining', type: 'expense', color: '#f97316' },
  { name: 'Transport', type: 'expense', color: '#3b82f6' },
  { name: 'Utilities', type: 'expense', color: '#06b6d4' },
  { name: 'Health', type: 'expense', color: '#ef4444' },
  { name: 'Entertainment', type: 'expense', color: '#ec4899' },
  { name: 'Shopping', type: 'expense', color: '#a855f7' },
  { name: 'Travel', type: 'expense', color: '#8b5cf6' },
  { name: 'Education', type: 'expense', color: '#84cc16' },
  { name: 'Subscriptions', type: 'expense', color: '#eab308' },
  { name: 'Other Expense', type: 'expense', color: '#64748b' },
];

export const DEFAULT_BUDGETS = {
  Housing: 1600,
  Groceries: 550,
  Dining: 250,
  Transport: 180,
  Utilities: 220,
  Shopping: 250,
  Entertainment: 150,
  Subscriptions: 60,
};

export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', locale: 'de-DE' },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB' },
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN' },
};

export const DEFAULT_SETTINGS = {
  currency: 'USD',
  theme: 'system',
  storageMode: 'local', // 'local' | 'api'
};

export function formatMoney(amount, currency = 'USD', options = {}) {
  const { code, locale } = CURRENCIES[currency] || CURRENCIES.USD;
  const value = Number(amount) || 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    maximumFractionDigits: options.compact ? 0 : 2,
    minimumFractionDigits: options.compact ? 0 : 2,
    ...options,
  }).format(value);
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function currentMonth() {
  return todayISO().slice(0, 7);
}

export function formatMonth(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShortMonth(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });
}

export function formatDate(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function shiftMonth(monthKey, delta) {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function colorForCategory(name, categories = DEFAULT_CATEGORIES) {
  return categories.find((c) => c.name === name)?.color || '#64748b';
}

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function makeDate(monthKey, day) {
  return `${monthKey}-${String(Math.min(day, 28)).padStart(2, '0')}`;
}

export function generateSampleData() {
  const now = currentMonth();
  const template = [
    { type: 'income', category: 'Salary', amount: 5200, day: 1, note: 'Monthly salary' },
    { type: 'expense', category: 'Housing', amount: 1550, day: 2, note: 'Rent' },
    { type: 'expense', category: 'Groceries', amount: 128.45, day: 3, note: 'Weekly groceries' },
    { type: 'expense', category: 'Utilities', amount: 142.8, day: 5, note: 'Electricity & internet' },
    { type: 'expense', category: 'Transport', amount: 64, day: 6, note: 'Transit pass' },
    { type: 'income', category: 'Freelance', amount: 640, day: 8, note: 'Design project' },
    { type: 'expense', category: 'Dining', amount: 78.5, day: 9, note: 'Dinner with friends' },
    { type: 'expense', category: 'Groceries', amount: 156.2, day: 11, note: 'Supermarket' },
    { type: 'expense', category: 'Shopping', amount: 189.99, day: 13, note: 'Running shoes' },
    { type: 'expense', category: 'Subscriptions', amount: 42.97, day: 14, note: 'Streaming & cloud' },
    { type: 'expense', category: 'Entertainment', amount: 46, day: 16, note: 'Cinema tickets' },
    { type: 'expense', category: 'Health', amount: 85, day: 18, note: 'Pharmacy' },
    { type: 'expense', category: 'Dining', amount: 52.4, day: 20, note: 'Lunch & coffee' },
    { type: 'expense', category: 'Groceries', amount: 112.75, day: 22, note: 'Farmers market' },
    { type: 'income', category: 'Investments', amount: 185, day: 24, note: 'Dividend payout' },
    { type: 'expense', category: 'Travel', amount: 240, day: 26, note: 'Weekend train' },
  ];

  const transactions = [];
  for (let offset = -5; offset <= 0; offset += 1) {
    const month = shiftMonth(now, offset);
    const variance = 1 + Math.sin(offset * 1.7) * 0.12;
    for (const item of template) {
      if (offset < 0 && item.category === 'Freelance' && offset % 2 !== 0) continue;
      const amount = Math.round(
        item.amount * (item.type === 'income' ? 1 : variance) * 100
      ) / 100;
      transactions.push({
        id: uid(),
        type: item.type,
        amount,
        category: item.category,
        date: makeDate(month, item.day),
        note: item.note,
        createdAt: new Date(`${month}-${String(item.day).padStart(2, '0')}T10:00:00.000Z`).toISOString(),
      });
    }
  }
  return {
    transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
    budgets: { ...DEFAULT_BUDGETS },
    recurring: [
      { id: uid(), type: 'income', category: 'Salary', amount: 5200, day: 1, note: 'Monthly salary' },
      { id: uid(), type: 'expense', category: 'Housing', amount: 1550, day: 2, note: 'Rent' },
      { id: uid(), type: 'expense', category: 'Subscriptions', amount: 42.97, day: 14, note: 'Streaming & cloud' },
    ],
  };
}
