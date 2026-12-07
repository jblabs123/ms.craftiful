import http from 'node:http';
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
import { initRealtime } from './realtime.ts';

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

// Optional: serve the built website (web/dist) from the same server.
const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api\/|socket\.io\/).*/, (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use(errorHandler);

const server = http.createServer(app);
initRealtime(server);
server.listen(env.port, () => {
  console.log(`Ms. Craftiful API listening on http://localhost:${env.port}`);
});
