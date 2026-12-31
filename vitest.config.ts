import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { TEST_ADMIN_PASSWORD, TEST_DATABASE_URL } from './db/db.mjs'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'db/*.test.mjs', '.claude/hooks/*.test.mjs'],
    setupFiles: ['src/test/setup.ts'],
    globalSetup: ['src/test/db-setup.ts'],
    env: { DATABASE_URL: TEST_DATABASE_URL, ADMIN_PASSWORD: TEST_ADMIN_PASSWORD },
    // The database tests share one database, so test files run one at a time.
    fileParallelism: false,
  },
})
