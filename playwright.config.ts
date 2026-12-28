import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke tests — scoped to the public `/demo` guest feed (no auth, no
 * seeded data needed). Runs against a deployed URL when BASE_URL is set
 * (e.g. `BASE_URL=https://feedmind.app pnpm test:e2e`), otherwise spins up
 * the local dev server.
 *
 * Deliberately NOT a full E2E suite: auth (Google OAuth / magic link),
 * payments, and live AI streaming are out of scope — too flaky/costly to be
 * worth it for a portfolio app. This is a regression net for the guest feed.
 */
const baseURL = process.env.BASE_URL || 'http://localhost:3000';
const useLocalServer = !process.env.BASE_URL;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'en-US',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  ...(useLocalServer
    ? {
        webServer: {
          command: 'pnpm dev',
          url: 'http://localhost:3000',
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),
});
