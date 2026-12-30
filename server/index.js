import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStore } from './store.js';
import { createApi } from './api.js';
import { securityMiddleware } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

export function createApp(store) {
  const app = express();

  for (const middleware of securityMiddleware()) app.use(middleware);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', createApi(store));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  // In production, serve the built React app from client/dist
  const distDir = path.join(root, 'client', 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PORT = Number(process.env.PORT || 4000);
  const store = await createStore();
  createApp(store).listen(PORT, () => {
    console.log(`Finance Manager API listening at http://localhost:${PORT} (store: ${store.driver})`);
  });
}
