import { defineConfig } from 'vitest/config'

// Integration tests need a live GreptimeDB; they are opt-in so a plain `bun test` never
// depends on an external service. Mirrors the reference implementation's gate.
const runIntegration = process.env.INTEGRATION === '1'

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    include: ['test/unit/**/*.test.ts', ...(runIntegration ? ['test/integration/**/*.test.ts'] : [])],
    exclude: ['node_modules', 'dist'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
