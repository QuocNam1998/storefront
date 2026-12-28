import { defineConfig, devices } from '@playwright/test'
import { TEST_ADMIN_PASSWORD, TEST_DATABASE_URL } from './db/db.mjs'
import { CONTROL_PORT, PROXY_PORT } from './e2e/db-proxy.mjs'
import { PHOTO_PORT } from './e2e/photo-store.mjs'

const isCI = Boolean(process.env.CI)

// Tests that change the database run in their own project, after the others, one at a time.
const CHANGES_DATABASE = /(database|loading)\.spec\.ts$/

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  forbidOnly: isCI,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: CHANGES_DATABASE },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testIgnore: CHANGES_DATABASE },
    {
      name: 'database',
      use: { ...devices['Desktop Chrome'] },
      testMatch: CHANGES_DATABASE,
      dependencies: ['desktop-chromium', 'mobile-chromium'],
      workers: 1,
    },
  ],
  webServer: [
    {
      // Lets loading.spec.ts make the database slow, unreachable or silent for the store under test.
      command: 'node e2e/db-proxy.mjs',
      url: `http://localhost:${CONTROL_PORT}`,
      reuseExistingServer: !isCI,
    },
    {
      // Takes the photos the store under test saves, in place of Vercel Blob.
      command: 'node e2e/photo-store.mjs',
      url: `http://localhost:${PHOTO_PORT}`,
      reuseExistingServer: !isCI,
    },
    {
      // Test the built store, as Vercel serves it. The development server builds pages while the tests open them,
      // and now and then answers with an error.
      command: 'pnpm build && pnpm start --port 5173',
      url: 'http://localhost:5173',
      env: {
        DATABASE_URL: TEST_DATABASE_URL.replace(':5433/', `:${PROXY_PORT}/`),
        ADMIN_PASSWORD: TEST_ADMIN_PASSWORD,
        VERCEL_BLOB_API_URL: `http://localhost:${PHOTO_PORT}`,
        // Made up: the stand-in takes any token.
        BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_test_token',
      },
      // In CI, always test a server this run started, never one left over from something else.
      reuseExistingServer: !isCI,
    },
  ],
})
