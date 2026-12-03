import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: {
    proxy: {
      '^/api/launches$': {
        target: process.env.OPERATOR_SANDBOX_MOCK_URL ?? 'http://127.0.0.1:8181',
        rewrite: () => '/launches',
      },
    },
  },
  build: {
    outDir: resolve(import.meta.dirname, '../../../dist/apps/operator-sandbox'),
    emptyOutDir: true,
  },
});
