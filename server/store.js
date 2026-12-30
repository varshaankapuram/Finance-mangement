import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, 'data.json');
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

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

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

export function validateTransaction(payload, partial = false) {
  if (!payload || typeof payload !== 'object') throw new ValidationError('Invalid payload');
  const out = {};
  if (!partial || payload.type !== undefined) {
    if (payload.type !== 'income' && payload.type !== 'expense') {
      throw new ValidationError('type must be "income" or "expense"');
    }
    out.type = payload.type;
  }
  if (!partial || payload.amount !== undefined) {
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) {
      throw new ValidationError('amount must be a positive number');
    }
    out.amount = Math.round(amount * 100) / 100;
  }
  if (!partial || payload.category !== undefined) {
    if (typeof payload.category !== 'string' || !payload.category.trim() || payload.category.length > 64) {
      throw new ValidationError('category is required (max 64 characters)');
    }
    out.category = payload.category.trim();
  }
  if (!partial || payload.date !== undefined) {
    const date = String(payload.date || '').trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      throw new ValidationError('date must be a valid YYYY-MM-DD date');
    }
    out.date = date;
  }
  if (!partial || payload.note !== undefined) {
    if (payload.note !== undefined && typeof payload.note !== 'string') {
      throw new ValidationError('note must be a string');
    }
    out.note = String(payload.note || '').trim().slice(0, 255);
  }
  return out;
}

export function validateBudget(payload) {
  const amount = Number(payload?.amount);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e12) {
    throw new ValidationError('amount must be a non-negative number');
  }
  return Math.round(amount * 100) / 100;
}

export function validateRecurring(payload) {
  const data = validateTransaction({ ...payload, date: '2026-01-15' });
  const day = Number(payload?.day);
  if (!Number.isInteger(day) || day < 1 || day > 28) {
    throw new ValidationError('day must be an integer between 1 and 28');
  }
  return { type: data.type, amount: data.amount, category: data.category, day, note: data.note };
}

function filterTransactions(list, filters = {}) {
  let result = list;
  if (filters.type) result = result.filter((t) => t.type === filters.type);
  if (filters.category) result = result.filter((t) => t.category === filters.category);
  if (filters.from) result = result.filter((t) => t.date >= filters.from);
  if (filters.to) result = result.filter((t) => t.date <= filters.to);
  if (filters.q) {
    const q = String(filters.q).toLowerCase();
    result = result.filter(
      (t) =>
        t.category.toLowerCase().includes(q) ||
        String(t.note || '').toLowerCase().includes(q) ||
        String(t.amount).includes(q)
    );
  }
  return result.sort((a, b) => (b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

function emptyUserState() {
  return {
    transactions: [],
    budgets: {},
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    recurring: [],
  };
}

export class JsonStore {
  constructor() {
    this.driver = 'json';
    this.state = { users: [], userData: {} };
    this.loaded = false;
  }

  async load() {
    if (this.loaded) return;
    try {
      const text = await fs.readFile(DATA_FILE, 'utf8');
      const parsed = JSON.parse(text);
      // Migrate legacy single-user shape to multi-user shape.
      if (!Array.isArray(parsed.users)) {
        this.state = { users: [], userData: {} };
      } else {
        this.state = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          userData: parsed.userData && typeof parsed.userData === 'object' ? parsed.userData : {},
        };
      }
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('[store] Could not read data.json:', err.message);
    }
    this.loaded = true;
  }

  async save() {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmp, DATA_FILE);
  }

  ensureUserData(userId) {
    if (!this.state.userData[userId]) this.state.userData[userId] = emptyUserState();
    return this.state.userData[userId];
  }

  // ---- Users ----
  async findUserByEmail(email) {
    await this.load();
    const normalized = String(email).trim().toLowerCase();
    return this.state.users.find((u) => u.email === normalized) || null;
  }

  async getUserById(id) {
    await this.load();
    return this.state.users.find((u) => u.id === id) || null;
  }

  async createUser({ name, email, passwordHash }) {
    await this.load();
    const user = {
      id: crypto.randomUUID(),
      name: String(name).trim(),
      email: String(email).trim().toLowerCase(),
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    this.state.users.push(user);
    this.ensureUserData(user.id);
    await this.save();
    return user;
  }

  // ---- Per-user data ----
  forUser(userId) {
    const store = this;
    return {
      async listTransactions(filters) {
        await store.load();
        return filterTransactions(store.ensureUserData(userId).transactions, filters);
      },
      async getTransaction(id) {
        await store.load();
        return store.ensureUserData(userId).transactions.find((t) => t.id === id) || null;
      },
      async createTransaction(payload) {
        await store.load();
        const data = validateTransaction(payload);
        const tx = { id: crypto.randomUUID(), ...data, createdAt: new Date().toISOString() };
        store.ensureUserData(userId).transactions.push(tx);
        await store.save();
        return tx;
      },
      async updateTransaction(id, payload) {
        await store.load();
        const list = store.ensureUserData(userId).transactions;
        const index = list.findIndex((t) => t.id === id);
        if (index === -1) return null;
        const data = validateTransaction(payload, true);
        const updated = { ...list[index], ...data };
        list[index] = updated;
        await store.save();
        return updated;
      },
      async deleteTransaction(id) {
        await store.load();
        const bucket = store.ensureUserData(userId);
        const before = bucket.transactions.length;
        bucket.transactions = bucket.transactions.filter((t) => t.id !== id);
        if (bucket.transactions.length === before) return false;
        await store.save();
        return true;
      },
      async listBudgets() {
        await store.load();
        return { ...store.ensureUserData(userId).budgets };
      },
      async setBudget(category, payload) {
        await store.load();
        if (typeof category !== 'string' || !category.trim()) throw new ValidationError('category is required');
        const amount = validateBudget(payload);
        const name = category.trim();
        store.ensureUserData(userId).budgets[name] = amount;
        await store.save();
        return { category: name, amount };
      },
      async deleteBudget(category) {
        await store.load();
        const budgets = store.ensureUserData(userId).budgets;
        if (!(category in budgets)) return false;
        delete budgets[category];
        await store.save();
        return true;
      },
      async listCategories() {
        await store.load();
        return [...store.ensureUserData(userId).categories];
      },
      async createCategory(payload) {
        await store.load();
        const bucket = store.ensureUserData(userId);
        const name = String(payload?.name || '').trim();
        const type = payload?.type;
        const color = String(payload?.color || '#64748b').trim();
        if (!name || name.length > 64) throw new ValidationError('name is required (max 64 characters)');
        if (type !== 'income' && type !== 'expense') throw new ValidationError('type must be "income" or "expense"');
        if (bucket.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          throw new ValidationError('category already exists');
        }
        const category = { name, type, color: /^#[0-9a-f]{6}$/i.test(color) ? color : '#64748b' };
        bucket.categories.push(category);
        await store.save();
        return category;
      },
      async deleteCategory(name) {
        await store.load();
        const bucket = store.ensureUserData(userId);
        const before = bucket.categories.length;
        bucket.categories = bucket.categories.filter((c) => c.name !== name);
        if (bucket.categories.length === before) return false;
        delete bucket.budgets[name];
        await store.save();
        return true;
      },
      async listRecurring() {
        await store.load();
        return [...store.ensureUserData(userId).recurring].sort((a, b) => a.day - b.day);
      },
      async createRecurring(payload) {
        await store.load();
        const rule = { id: crypto.randomUUID(), ...validateRecurring(payload), createdAt: new Date().toISOString() };
        store.ensureUserData(userId).recurring.push(rule);
        await store.save();
        return rule;
      },
      async deleteRecurring(id) {
        await store.load();
        const bucket = store.ensureUserData(userId);
        const before = bucket.recurring.length;
        bucket.recurring = bucket.recurring.filter((r) => r.id !== id);
        if (bucket.recurring.length === before) return false;
        await store.save();
        return true;
      },
    };
  }
}

export class MySQLStore {
  constructor(pool) {
    this.pool = pool;
    this.driver = 'mysql';
  }

  async ensureSchema() {
    const sql = await fs.readFile(SCHEMA_FILE, 'utf8');
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const connection = await this.pool.getConnection();
    try {
      for (const stmt of statements) {
        await connection.query(stmt);
      }
    } finally {
      connection.release();
    }
  }

  async findUserByEmail(email) {
    const normalized = String(email).trim().toLowerCase();
    const [rows] = await this.pool.query(
      `SELECT id, name, email, password_hash AS passwordHash, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
       FROM users WHERE email = ?`,
      [normalized]
    );
    return rows[0] || null;
  }

  async getUserById(id) {
    const [rows] = await this.pool.query(
      `SELECT id, name, email, password_hash AS passwordHash, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
       FROM users WHERE id = ?`,
      [id]
    );
    return rows[0] || null;
  }

  async createUser({ name, email, passwordHash }) {
    const id = crypto.randomUUID();
    const normalizedEmail = String(email).trim().toLowerCase();
    await this.pool.query(
      'INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)',
      [id, String(name).trim(), normalizedEmail, passwordHash]
    );
    const connection = await this.pool.getConnection();
    try {
      for (const c of DEFAULT_CATEGORIES) {
        await connection.query(
          'INSERT IGNORE INTO categories (user_id, name, type, color) VALUES (?, ?, ?, ?)',
          [id, c.name, c.type, c.color]
        );
      }
    } finally {
      connection.release();
    }
    return this.getUserById(id);
  }

  forUser(userId) {
    const pool = this.pool;
    return {
      async listTransactions(filters = {}) {
        const where = ['user_id = ?'];
        const params = [userId];
        if (filters.type) { where.push('type = ?'); params.push(filters.type); }
        if (filters.category) { where.push('category = ?'); params.push(filters.category); }
        if (filters.from) { where.push('transaction_date >= ?'); params.push(filters.from); }
        if (filters.to) { where.push('transaction_date <= ?'); params.push(filters.to); }
        if (filters.q) {
          where.push('(category LIKE ? OR note LIKE ? OR CAST(amount AS CHAR) LIKE ?)');
          const like = `%${filters.q}%`;
          params.push(like, like, like);
        }
        const clause = `WHERE ${where.join(' AND ')}`;
        const [rows] = await pool.query(
          `SELECT id, type, amount, category, DATE_FORMAT(transaction_date, '%Y-%m-%d') AS date, note,
                  DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt
           FROM transactions ${clause} ORDER BY transaction_date DESC, created_at DESC`,
          params
        );
        return rows.map((r) => ({ ...r, amount: Number(r.amount) }));
      },
      async getTransaction(id) {
        const [rows] = await pool.query(
          `SELECT id, type, amount, category, DATE_FORMAT(transaction_date, '%Y-%m-%d') AS date, note,
                  DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS createdAt
           FROM transactions WHERE id = ? AND user_id = ?`,
          [id, userId]
        );
        return rows[0] ? { ...rows[0], amount: Number(rows[0].amount) } : null;
      },
      async createTransaction(payload) {
        const data = validateTransaction(payload);
        const id = crypto.randomUUID();
        await pool.query(
          'INSERT INTO transactions (id, user_id, type, amount, category, transaction_date, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, userId, data.type, data.amount, data.category, data.date, data.note]
        );
        return this.getTransaction(id);
      },
      async updateTransaction(id, payload) {
        const data = validateTransaction(payload, true);
        const fields = [];
        const params = [];
        if (data.type !== undefined) { fields.push('type = ?'); params.push(data.type); }
        if (data.amount !== undefined) { fields.push('amount = ?'); params.push(data.amount); }
        if (data.category !== undefined) { fields.push('category = ?'); params.push(data.category); }
        if (data.date !== undefined) { fields.push('transaction_date = ?'); params.push(data.date); }
        if (data.note !== undefined) { fields.push('note = ?'); params.push(data.note); }
        if (!fields.length) return this.getTransaction(id);
        const [result] = await pool.query(
          `UPDATE transactions SET ${fields.join(', ')} WHERE id = ? AND user_id = ?`,
          [...params, id, userId]
        );
        return result.affectedRows ? this.getTransaction(id) : null;
      },
      async deleteTransaction(id) {
        const [result] = await pool.query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [id, userId]);
        return result.affectedRows > 0;
      },
      async listBudgets() {
        const [rows] = await pool.query('SELECT category, amount FROM budgets WHERE user_id = ?', [userId]);
        return Object.fromEntries(rows.map((r) => [r.category, Number(r.amount)]));
      },
      async setBudget(category, payload) {
        if (typeof category !== 'string' || !category.trim()) throw new ValidationError('category is required');
        const amount = validateBudget(payload);
        const name = category.trim();
        await pool.query(
          'INSERT INTO budgets (user_id, category, amount) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE amount = VALUES(amount)',
          [userId, name, amount]
        );
        return { category: name, amount };
      },
      async deleteBudget(category) {
        const [result] = await pool.query('DELETE FROM budgets WHERE category = ? AND user_id = ?', [category, userId]);
        return result.affectedRows > 0;
      },
      async listCategories() {
        const [rows] = await pool.query('SELECT name, type, color FROM categories WHERE user_id = ? ORDER BY type, name', [userId]);
        return rows;
      },
      async createCategory(payload) {
        const name = String(payload?.name || '').trim();
        const type = payload?.type;
        const color = String(payload?.color || '#64748b').trim();
        if (!name || name.length > 64) throw new ValidationError('name is required (max 64 characters)');
        if (type !== 'income' && type !== 'expense') throw new ValidationError('type must be "income" or "expense"');
        const safeColor = /^#[0-9a-f]{6}$/i.test(color) ? color : '#64748b';
        try {
          await pool.query('INSERT INTO categories (user_id, name, type, color) VALUES (?, ?, ?, ?)', [userId, name, type, safeColor]);
        } catch (err) {
          if (err.code === 'ER_DUP_ENTRY') throw new ValidationError('category already exists');
          throw err;
        }
        return { name, type, color: safeColor };
      },
      async deleteCategory(name) {
        const connection = await pool.getConnection();
        try {
          await connection.beginTransaction();
          await connection.query('DELETE FROM budgets WHERE category = ? AND user_id = ?', [name, userId]);
          const [result] = await connection.query('DELETE FROM categories WHERE name = ? AND user_id = ?', [name, userId]);
          await connection.commit();
          return result.affectedRows > 0;
        } catch (err) {
          await connection.rollback();
          throw err;
        } finally {
          connection.release();
        }
      },
      async listRecurring() {
        const [rows] = await pool.query(
          `SELECT id, type, amount, category, day, note,
                  DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
           FROM recurring_rules WHERE user_id = ? ORDER BY day, created_at`,
          [userId]
        );
        return rows.map((r) => ({ ...r, amount: Number(r.amount), day: Number(r.day) }));
      },
      async createRecurring(payload) {
        const data = validateRecurring(payload);
        const id = crypto.randomUUID();
        await pool.query(
          'INSERT INTO recurring_rules (id, user_id, type, amount, category, day, note) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [id, userId, data.type, data.amount, data.category, data.day, data.note]
        );
        const [rows] = await pool.query(
          `SELECT id, type, amount, category, day, note,
                  DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%s.000Z') AS createdAt
           FROM recurring_rules WHERE id = ? AND user_id = ?`,
          [id, userId]
        );
        return { ...rows[0], amount: Number(rows[0].amount), day: Number(rows[0].day) };
      },
      async deleteRecurring(id) {
        const [result] = await pool.query('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?', [id, userId]);
        return result.affectedRows > 0;
      },
    };
  }
}

export async function createStore() {
  if (process.env.DB_HOST) {
    try {
      const pool = mysql.createPool({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'finance_manager',
        waitForConnections: true,
        connectionLimit: 5,
      });
      const store = new MySQLStore(pool);
      await store.ensureSchema();
      console.log('[store] Connected to MySQL');
      return store;
    } catch (err) {
      console.error(`[store] MySQL unavailable (${err.message}); falling back to local JSON file store`);
    }
  }
  return new JsonStore();
}
