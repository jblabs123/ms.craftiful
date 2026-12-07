import http from 'node:http';
import { env } from './env.ts';
import app from './app.ts';
import { initRealtime } from './realtime.ts';

// Long-running server (local dev, or a host with WebSockets): HTTP + Socket.IO.
const server = http.createServer(app);
initRealtime(server);
server.listen(env.port, () => {
  console.log(`Ms. Craftiful API listening on http://localhost:${env.port}`);
});
