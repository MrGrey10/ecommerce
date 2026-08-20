import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['src/**/*.spec.{ts,tsx}'],
  },
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
});
