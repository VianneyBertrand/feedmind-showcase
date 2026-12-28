import { defineConfig, devices } from '@playwright/test';

/**
 * Browser checks against a throwaway copy of the app, started by
 * `scripts/verify.sh`: local Convex, seeded data, no key. Never run these
 * against production, they create and delete accounts. The checks that do run
 * against production are in `playwright.config.ts`.
 */
const baseURL = process.env.VERIFY_URL;
if (!baseURL?.startsWith('http://localhost:')) {
  throw new Error('Run these through scripts/verify.sh: they need the local app it starts.');
}

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };
// Chromium at a phone's size: Safari itself is not covered.
const phone = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };

export default defineConfig({
  testDir: './tests/verify',
  outputDir: `${process.env.VERIFY_OUT}/traces`,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: Number(process.env.VERIFY_WORKERS || 1),
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    actionTimeout: 15_000,
    navigationTimeout: 45_000, // the first visit compiles the page
    trace: 'retain-on-failure',
    contextOptions: { reducedMotion: 'reduce' },
    // Claude Code in the cloud ships its own Chrome and blocks Playwright's download.
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
  projects: [
    { name: 'desktop-en', use: { ...desktop, locale: 'en-US' } },
    { name: 'phone-fr', use: { ...phone, locale: 'fr-FR' } },
    { name: 'desktop-fr', use: { ...desktop, locale: 'fr-FR' } },
    { name: 'phone-en', use: { ...phone, locale: 'en-US' } },
  ],
});
