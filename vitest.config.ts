import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['{apps,libs}/**/*.test.{ts,tsx}'], environment: 'node' },
});
