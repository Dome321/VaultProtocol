import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173 },
  // Rapier-compat bettet sein WASM ein (~4 MB) – lokal unkritisch.
  build: { chunkSizeWarningLimit: 6000 },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
