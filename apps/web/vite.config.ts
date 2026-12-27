/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = process.env.VITE_BACKEND_URL ?? 'http://localhost:8000'
const port = Number(process.env.WEB_PORT ?? 3000)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Port 3000, so this app runs next to the old frontend (8080 Docker, 5173 dev) against one backend.
  server: {
    port,
    strictPort: true,
    proxy: {
      // REST and the WebSocket stream (/api/ws/stream) both live under /api.
      '/api': { target: backend, changeOrigin: true, ws: true },
    },
  },
  preview: { port, strictPort: true },
  build: {
    // React, TanStack Query and Lightweight Charts load with the dashboard (~180 kB gzip); other pages are split.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      // Floors at today's level: coverage may go up, never down. Changed lines need 80 % (CI, diff-cover).
      thresholds: { lines: 88, statements: 87, functions: 84, branches: 78 },
    },
  },
})
