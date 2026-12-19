import { execSync } from 'node:child_process'
import { defineConfig, devices } from '@playwright/test'

function hasBun(): boolean {
  if (process.versions.bun) return true
  try {
    execSync(process.platform === 'win32' ? 'where bun' : 'command -v bun', { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

const pkgRunner = hasBun() ? 'bun' : 'npm'

const python =
  process.env.E2E_PYTHON ??
  (process.platform === 'win32' ? '.venv\\Scripts\\python.exe' : '.venv/bin/python')

export default defineConfig({
  testDir: './tests-e2e',
  testMatch: ['**/*.spec.ts'],
  timeout: 100_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: `${python} -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000`,
      url: 'http://127.0.0.1:8000/api/health',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `${pkgRunner} run dev:web -- --host 127.0.0.1 --port 5173 --strictPort`,
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `${pkgRunner} run dev:partner -- --host 127.0.0.1 --port 5174 --strictPort`,
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `${pkgRunner} run dev:admin -- --host 127.0.0.1 --port 5175 --strictPort`,
      url: 'http://127.0.0.1:5175',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
