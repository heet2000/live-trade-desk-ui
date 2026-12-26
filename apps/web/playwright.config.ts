import { defineConfig } from '@playwright/test'

/**
 * End-to-end tests against a running frontend on http://localhost:3000 (they do not start it):
 *   make up && make e2e     -> the Docker frontend, or `make dev` in another terminal for the Vite dev server
 * Most specs need the backend of the Live-Trading-Dashboard repo (loaded data, demo user, paper engine).
 * Specs under e2e/mocked/ answer the API themselves (page.route), so they need only this frontend.
 * PW_CHROME_PATH=/path/to/chrome uses an installed Chrome instead of `npx playwright install chromium`.
 */
const chrome = process.env.PW_CHROME_PATH

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    ...(chrome ? { launchOptions: { executablePath: chrome, args: ['--no-sandbox'] } } : {}),
  },
})
