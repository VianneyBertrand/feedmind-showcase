import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { existsSync } from 'fs';
import path from 'path';
import { defineConfig } from 'vitest/config';

/**
 * Every story, rendered in a real browser and checked for accessibility, on both
 * screen sizes: in French in each theme, and in English. Contrast depends on the
 * theme, names and lengths on the language, and neither on the other.
 */
const SCREENS = ['phone', 'computer'];
const LOOKS = [
  { name: 'dark', theme: 'dark', locale: 'fr' },
  { name: 'light', theme: 'light', locale: 'fr' },
  { name: 'english', theme: 'dark', locale: 'en' },
];

// In a cloud session the browser is already installed, outside Playwright's folder.
const CLOUD_CHROMIUM = '/opt/pw-browsers/chromium';
const executablePath = existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined;

const stories = LOOKS.flatMap(({ name, theme, locale }) =>
  SCREENS.map((screen) => ({
    plugins: [storybookTest({ configDir: path.resolve(__dirname, '.storybook') })],
    test: {
      name: `stories-${name}-${screen}`,
      // Read by .storybook/preview.tsx: Storybook sizes the page itself, per story.
      env: { STORYBOOK_THEME: theme, STORYBOOK_LOCALE: locale, STORYBOOK_SCREEN: screen },
      browser: {
        enabled: true,
        headless: true,
        screenshotFailures: false,
        provider: playwright({ launchOptions: { executablePath } }),
        instances: [{ browser: 'chromium' as const }],
      },
    },
  })),
);

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        test: {
          name: 'unit',
          // Node stays the default: the Convex integration tests (convex-test) and the
          // pure-function unit tests neither need nor want a DOM. Component tests opt
          // in per file with a `@vitest-environment jsdom` docblock, so the fast
          // majority stays fast and a global switch can't destabilise convex-test.
          environment: 'node',
          // `.tsx` was excluded here, which is why no component in this repo could be
          // rendered in a test at all.
          include: ['tests/**/*.test.{ts,tsx}'],
          setupFiles: ['tests/setup.ts'],
          // `pnpm build` runs this suite, and Vercel builds with NODE_ENV=production.
          // React then loads its *production* bundles, where `React.act` is absent —
          // every Testing Library render dies with "React.act is not a function".
          // Pinning it here means the suite behaves the same however it is invoked.
          env: { NODE_ENV: 'test' },
        },
        resolve: {
          alias: {
            '@': path.resolve(__dirname, './src'),
          },
        },
      },
      ...stories,
    ],
  },
});
