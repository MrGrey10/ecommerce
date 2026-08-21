import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const alias = { '@': resolve(__dirname, 'src') };

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: { alias },
  test: {
    projects: [
      {
        esbuild: { jsx: 'automatic' },
        resolve: { alias },
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.spec.ts'],
        },
      },
      {
        esbuild: { jsx: 'automatic' },
        resolve: { alias },
        test: {
          name: 'browser',
          environment: 'jsdom',
          include: ['src/**/*.spec.tsx'],
          setupFiles: ['./vitest.setup.ts'],
        },
      },
    ],
  },
});
