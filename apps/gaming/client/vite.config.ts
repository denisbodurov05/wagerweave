import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { skinAssets } from '../../../tools/skin-assets';

export default defineConfig({
  root: 'apps/gaming/client',
  publicDir: false,
  plugins: [react(), skinAssets()],
  optimizeDeps: { include: ['@bufbuild/protobuf/wkt'] },
  server: {
    proxy: {
      '/rpc': {
        target:
          process.env.RGS_PROXY_TARGET ??
          process.env.ENGINE_PROXY_TARGET ??
          'http://127.0.0.1:9090',
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/rpc/, ''),
      },
    },
  },
  build: { outDir: '../../../dist/apps/client', emptyOutDir: true, sourcemap: true },
});
