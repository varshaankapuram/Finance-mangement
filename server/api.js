import express from 'express';
import { buildSummary } from './analytics.js';
import { buildForecast, buildInsights } from './forecast.js';
import { ValidationError } from './store.js';

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function createApi(store) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true, driver: store.driver, timestamp: new Date().toISOString() });
  });

  // ---- Transactions ----
  router.get('/transactions', asyncHandler(async (req, res) => {
    const transactions = await store.listTransactions(req.query);
    res.json({ transactions, total: transactions.length });
  }));

  router.post('/transactions', asyncHandler(async (req, res) => {
    const transaction = await store.createTransaction(req.body);
    res.status(201).json({ transaction });
  }));

  router.get('/transactions/:id', asyncHandler(async (req, res) => {
    const transaction = await store.getTransaction(req.params.id);
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ transaction });
  }));

  router.put('/transactions/:id', asyncHandler(async (req, res) => {
    const transaction = await store.updateTransaction(req.params.id, req.body);
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ transaction });
  }));

  router.delete('/transactions/:id', asyncHandler(async (req, res) => {
    const deleted = await store.deleteTransaction(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Transaction not found' });
    res.status(204).end();
  }));

  // ---- Budgets ----
  router.get('/budgets', asyncHandler(async (_req, res) => {
    res.json({ budgets: await store.listBudgets() });
  }));

  router.put('/budgets/:category', asyncHandler(async (req, res) => {
    const budget = await store.setBudget(req.params.category, req.body);
    res.json({ budget });
  }));

  router.delete('/budgets/:category', asyncHandler(async (req, res) => {
    const deleted = await store.deleteBudget(req.params.category);
    if (!deleted) return res.status(404).json({ error: 'Budget not found' });
    res.status(204).end();
  }));

  // ---- Categories ----
  router.get('/categories', asyncHandler(async (_req, res) => {
    res.json({ categories: await store.listCategories() });
  }));

  router.post('/categories', asyncHandler(async (req, res) => {
    const category = await store.createCategory(req.body);
    res.status(201).json({ category });
  }));

  router.delete('/categories/:name', asyncHandler(async (req, res) => {
    const deleted = await store.deleteCategory(req.params.name);
    if (!deleted) return res.status(404).json({ error: 'Category not found' });
    res.status(204).end();
  }));

  // ---- Recurring rules ----
  router.get('/recurring', asyncHandler(async (_req, res) => {
    const recurring = await store.listRecurring();
    res.json({ recurring, total: recurring.length });
  }));

  router.post('/recurring', asyncHandler(async (req, res) => {
    const recurring = await store.createRecurring(req.body);
    res.status(201).json({ recurring });
  }));

  router.delete('/recurring/:id', asyncHandler(async (req, res) => {
    const deleted = await store.deleteRecurring(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Recurring rule not found' });
    res.status(204).end();
  }));

  // ---- Financial summary / analytics ----
  router.get('/summary', asyncHandler(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : new Date().toISOString().slice(0, 7);
    const [transactions, budgets] = await Promise.all([
      store.listTransactions(),
      store.listBudgets(),
    ]);
    res.json(buildSummary(transactions, budgets, month));
  }));

  router.get('/forecast', asyncHandler(async (req, res) => {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : new Date().toISOString().slice(0, 7);
    const [transactions, budgets, recurring] = await Promise.all([
      store.listTransactions(),
      store.listBudgets(),
      store.listRecurring(),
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
