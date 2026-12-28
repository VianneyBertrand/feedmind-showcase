import { test, expect } from '@playwright/test';

/**
 * Smoke tests for the public `/demo` guest feed — the one flow that needs no
 * auth and no per-user data. Its content is frozen in `src/lib/demo/`, so an
 * empty feed or a request for a summary is a failure, not a slow day.
 */
test.describe('/demo — guest feed', () => {
  test('loads with core chrome and no error boundary', async ({ page }) => {
    await page.goto('/demo');

    // Brand + main landmark render
    await expect(page.getByText('feedmind', { exact: true }).first()).toBeVisible();
    await expect(page.locator('main').first()).toBeVisible();

    // Demo banner CTA — locale-independent anchor to signup
    await expect(page.locator('a[href="/signup"]').filter({ visible: true }).first()).toBeVisible();

    // No error boundary surfaced
    await expect(
      page.getByText(/something went wrong|une erreur (est|s'est)/i)
    ).toHaveCount(0);
  });

  test('no console errors or CSP violations on load', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (m) => {
      // ignore benign browser noise; keep app-level + CSP errors
      if (m.type() === 'error' && !/favicon|net::ERR|ResizeObserver/i.test(m.text())) {
        consoleErrors.push(m.text());
      }
    });

    await page.goto('/demo');
    await page.waitForLoadState('networkidle').catch(() => {});

    expect(consoleErrors, `console errors:\n${consoleErrors.join('\n')}`).toHaveLength(0);
  });

  test('signup CTA navigates to /signup', async ({ page }) => {
    await page.goto('/demo');
    await page.locator('a[href="/signup"]').filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/signup(\/|\?|$)/);
  });

  test('the creators in the sidebar filter the feed', async ({ page }) => {
    await page.goto('/demo');
    const creators = page.locator('aside a[href^="/demo?creator="]');
    await expect(creators).toHaveCount(7);

    // Choosing one must not throw / blank the page
    await creators.first().click();
    await expect(page).toHaveURL(/\/demo\?creator=/);
    await expect(page.locator('main').first()).toBeVisible();
  });

  test('a feed card opens the summary dialog and closes cleanly', async ({ page }) => {
    await page.goto('/demo');
    const summaryRequests: string[] = [];
    page.on('request', (r) => {
      if (/\/api\/(summary|summarize)/.test(r.url())) summaryRequests.push(r.url());
    });

    const cards = page.locator('main article');
    await expect(cards).toHaveCount(8);
    await cards.first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByRole('heading').first()).toBeVisible();
    await expect(dialog.getByRole('listitem').first()).toBeVisible();
    expect(summaryRequests).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});
