import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', ['lcov', { projectRoot: '../..' }]],
      exclude: ['src/**/*.test.ts'],
    },
  },
})
