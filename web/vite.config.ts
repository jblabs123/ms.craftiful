import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api and /socket.io are proxied to the Node server.
export default defineConfig({
  plugins: [react()],
  // The background-removal worker loads its AI runtime on demand, which needs module workers.
  worker: { format: 'es' },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
