import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Dev proxy target. DEV_API_PROXY_TARGET has no VITE_ prefix, so it is read
  // here only and never embedded in the browser bundle. Set it in client/.env
  // when the backend listens on a port other than the default 3000
  // (server/.env PORT).
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '');
  const apiProxyTarget = env.DEV_API_PROXY_TARGET || 'http://localhost:3000';

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Dev proxy: forwards same-origin `/api/*` calls to the backend. The
      // backend currently ships NO CORS middleware, so for browser development
      // set VITE_API_BASE_URL=/api/v1 to route through this proxy (same-origin,
      // the HttpOnly refresh cookie works, no CORS needed). The default
      // absolute VITE_API_BASE_URL bypasses the proxy and is used for Node
      // tooling / tests, or once the backend enables CORS (Phase 16).
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
