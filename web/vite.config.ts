/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const api = process.env.API_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': r('./src'), '@shared': r('../shared') } },
  server: {
    proxy: { '/api': api, '/uploads': api },
    fs: { allow: [r('.'), r('../shared')] },
  },
  build: { target: 'es2022', sourcemap: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    // Page tests lazy-load routes; under a loaded machine (CI, parallel builds) 1 s findBy and 5 s tests time out.
    testTimeout: 20000,
  },
});
