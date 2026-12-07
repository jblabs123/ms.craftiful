import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from './env.ts';
import { publicRouter } from './routes/public.ts';
import { ownerRouter } from './routes/owner.ts';
import { errorHandler } from './errors.ts';

/**
 * The Express app without a listener.
 * - Local / long-running hosts: src/index.ts wraps it with http.listen + Socket.IO.
 * - Vercel: this module's default export is the function entrypoint (see vercel.json).
 */
const app = express();
if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');

// The React Native app sends no Origin header, so it is unaffected by CORS.
app.use(cors({ origin: env.corsOrigins }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.use(
  '/api',
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-8', legacyHeaders: false }),
);
app.use('/api/owner', ownerRouter);
app.use('/api', publicRouter);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Local single-server mode: serve the built website (web/dist) if present. Not used on Vercel.
if (!process.env.VERCEL) {
  const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }
}

app.use(errorHandler);

export default app;
