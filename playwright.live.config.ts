import { defineConfig, devices } from '@playwright/test'

// This suite targets a deployed environment and never starts local servers.
export default defineConfig({
  testDir: './tests-live',
  timeout: 45_000,
  use: {
    baseURL: process.env.LIVE_WEB_URL ?? 'https://dinevina-demo.duckdns.org',
    ...devices['Desktop Chrome'],
  },
})
