import express from 'express';
import { buildSummary } from './analytics.js';
import { buildForecast, buildInsights } from './forecast.js';
import { ValidationError } from './store.js';
import {
  hashPassword,
  normalizeEmail,
  publicUser,
  requireAuth,
  signToken,
  validateLogin,
  validateRegistration,
  verifyPassword,
} from './auth.js';

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function userStore(store, req) {
  if (typeof store.forUser !== 'function') {
    throw new Error('Store does not support user scoping.');
  }
  return store.forUser(req.user.id);
}

export function createApi(store) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, driver: store.driver, timestamp: new Date().toISOString() });
  });

  // ---- Auth ----
  router.post('/auth/register', asyncHandler(async (req, res) => {
    const data = validateRegistration(req.body);
    const existing = await store.findUserByEmail(data.email);
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });
    const user = await store.createUser({
      name: data.name,
      email: data.email,
      passwordHash: await hashPassword(data.password),
    });
    const token = signToken(user);
    res.status(201).json({ token, user: publicUser(user) });
  }));

  router.post('/auth/login', asyncHandler(async (req, res) => {
    const data = validateLogin(req.body);
    const user = await store.findUserByEmail(data.email);
    const ok = user && await verifyPassword(data.password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password.' });
    const token = signToken(user);
    res.json({ token, user: publicUser(user) });
  }));

  router.get('/auth/me', requireAuth, asyncHandler(async (req, res) => {
    const user = await store.getUserById(req.user.id);
    if (!user) return res.status(401).json({ error: 'Account not found. Please sign in again.' });
    res.json({ user: publicUser(user) });
  }));

  router.post('/auth/logout', (_req, res) => {
    // Stateless JWT: client removes token. Endpoint exists for API symmetry.
    res.status(204).end();
  });

  // All routes below require a signed-in user.
  router.use(requireAuth);

  // ---- Transactions ----
  router.get('/transactions', asyncHandler(async (req, res) => {
    const transactions = await userStore(store, req).listTransactions(req.query);
    res.json({ transactions, total: transactions.length });
  }));

  router.post('/transactions', asyncHandler(async (req, res) => {
    const transaction = await userStore(store, req).createTransaction(req.body);
    res.status(201).json({ transaction });
  }));

  router.get('/transactions/:id', asyncHandler(async (req, res) => {
    const transaction = await userStore(store, req).getTransaction(req.params.id);
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ transaction });
  }));

  router.put('/transactions/:id', asyncHandler(async (req, res) => {
    const transaction = await userStore(store, req).updateTransaction(req.params.id, req.body);
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ transaction });
  }));

  router.delete('/transactions/:id', asyncHandler(async (req, res) => {
    const deleted = await userStore(store, req).deleteTransaction(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Transaction not found' });
    res.status(204).end();
  }));

  // ---- Budgets ----
  router.get('/budgets', asyncHandler(async (req, res) => {
    res.json({ budgets: await userStore(store, req).listBudgets() });
  }));

  router.put('/budgets/:category', asyncHandler(async (req, res) => {
    const budget = await userStore(store, req).setBudget(req.params.category, req.body);
    res.json({ budget });
  }));

  router.delete('/budgets/:category', asyncHandler(async (req, res) => {
    const deleted = await userStore(store, req).deleteBudget(req.params.category);
    if (!deleted) return res.status(404).json({ error: 'Budget not found' });
    res.status(204).end();
  }));

  // ---- Categories ----
  router.get('/categories', asyncHandler(async (req, res) => {
    res.json({ categories: await userStore(store, req).listCategories() });
  }));

  router.post('/categories', asyncHandler(async (req, res) => {
    const category = await userStore(store, req).createCategory(req.body);
    res.status(201).json({ category });
  }));

  router.delete('/categories/:name', asyncHandler(async (req, res) => {
    const deleted = await userStore(store, req).deleteCategory(req.params.name);
    if (!deleted) return res.status(404).json({ error: 'Category not found' });
    res.status(204).end();
  }));

  // ---- Recurring rules ----
  router.get('/recurring', asyncHandler(async (req, res) => {
    const recurring = await userStore(store, req).listRecurring();
    res.json({ recurring, total: recurring.length });
  }));

  router.post('/recurring', asyncHandler(async (req, res) => {
    const recurring = await userStore(store, req).createRecurring(req.body);
    res.status(201).json({ recurring });
  }));

  router.delete('/recurring/:id', asyncHandler(async (req, res) => {
    const deleted = await userStore(store, req).deleteRecurring(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Recurring rule not found' });
    res.status(204).end();
  }));

  // ---- Financial summary / analytics ----
  router.get('/summary', asyncHandler(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : new Date().toISOString().slice(0, 7);
    const scoped = userStore(store, req);
    const [transactions, budgets] = await Promise.all([
      scoped.listTransactions(),
      scoped.listBudgets(),
    ]);
    res.json(buildSummary(transactions, budgets, month));
  }));

  router.get('/forecast', asyncHandler(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : new Date().toISOString().slice(0, 7);
    const scoped = userStore(store, req);
    const [transactions, budgets, recurring] = await Promise.all([
      scoped.listTransactions(),
      scoped.listBudgets(),
      scoped.listRecurring(),
    ]);
    res.json({
      forecast: buildForecast(transactions, recurring, budgets, month, req.query.months),
      insights: buildInsights(transactions, budgets, month),
    });
  }));

  router.use((err, _req, res, _next) => {
    if (err instanceof ValidationError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error('[api]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return router;
}
