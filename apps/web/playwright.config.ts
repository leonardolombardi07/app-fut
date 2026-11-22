import { defineConfig, devices } from '@playwright/test'

/* A port of its own: the tests never share a server with someone's `pnpm dev`. */
const port = 3210

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
  },
  expect: {
    toHaveScreenshot: { animations: 'disabled' },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
    /* The same screens at desktop width, where the side rail replaces the bottom bar. */
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testMatch: /screens\.spec\.ts/ },
  ],
  webServer: {
    /* The production build, with the component catalog switched on for the visual tests. */
    command: 'pnpm build && pnpm start',
    env: { PORT: String(port), VITE_CATALOG: '1' },
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
