import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3010'
const startLocalServer = !process.env.PLAYWRIGHT_BASE_URL

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: startLocalServer
    ? {
        command: 'npx next dev --hostname 127.0.0.1 --port 3010',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
        env: {
          ...process.env,
          E2E_AUTH_BYPASS: '1',
        },
      }
    : undefined,
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    {
      name: 'iphone-390',
      use: {
        ...devices['iPhone 14'],
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'iphone-375',
      use: {
        ...devices['iPhone SE'],
        browserName: 'chromium',
        viewport: { width: 375, height: 667 },
      },
    },
  ],
})
