/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const backend = process.env.VITE_BACKEND_URL ?? 'http://localhost:8000'
const port = Number(process.env.WEB_PORT ?? 3000)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Port 3000 (WEB_PORT changes it); the backend of the Live-Trading-Dashboard repo runs on 8000.
  server: {
    port,
    strictPort: true,
    proxy: {
      // REST and the WebSocket stream (/api/v1/ws) both live under /api.
      '/api': { target: backend, changeOrigin: true, ws: true },
    },
  },
  preview: { port, strictPort: true },
  build: {
    // React and TanStack Query load with the Live page; other pages are split into their own chunks.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
    css: { include: [/\.css\?raw$/] }, // only as text, for the check of the class names
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
      // Floors at today's level: coverage may go up, never down. Changed lines need 80 % (CI, diff-cover).
      thresholds: { lines: 88, statements: 87, functions: 84, branches: 78 },
    },
  },
})
