import { test, expect } from './harness';
import { generateSummaryToken } from '../../convex/lib/signedToken';
import fixtures from '../../src/lib/demo/content.data.json';
import demo from '../../src/lib/demo/content.data.json';

/** Every page a visitor can open without an account. */
const PAGES = [
  ['landing', '/'],
  ['demo', '/demo'],
  ['pricing', '/pricing'],
  ['login', '/login'],
  ['signup', '/signup'],
  ['privacy', '/privacy'],
  ['legal', '/legal'],
] as const;

/** Written in French only. */
const FRENCH_ONLY = ['privacy', 'legal'];

for (const [name, path] of PAGES) {
  test(`${name} page`, async ({ page, look, lang }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await page.waitForLoadState('networkidle');
    await look(name, { anyLanguage: FRENCH_ONLY.includes(name) });
  });
}

test('keyboard: the menu can be skipped, and every stop shows where it is', async ({ page, t }) => {
  for (const path of ['/login', '/pricing', '/demo']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: t('nav.skip') })).toBeFocused();
    // Until the end of the page, or enough to have met every kind of control.
    for (let stop = 2; stop <= 12; stop++) {
      await page.keyboard.press('Tab');
      // Past the last control: the body, or the button of Next's development overlay.
      if (await page.evaluate(() => document.activeElement!.matches('body, nextjs-portal'))) break;
      // Read once the ring has faded in.
      await expect
        .poll(() => page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), { message: `${path}, stop ${stop}` })
        .not.toBe('none');
    }
  }
});

test('the daily email, from its real template', async ({ page, look, lang }) => {
  await page.goto(`/landing/digest-preview?locale=${lang}`);
  await expect(page.locator('a[href^="#summary-"]').first()).toBeVisible();
  await look('digest-email', { email: true });
});

test('demo: the videos show and a summary opens and closes', async ({ page, look, lang }) => {
  await page.goto('/demo');
  const { videos } = demo[lang];
  const cards = page.locator('main article');
  await expect(cards).toHaveCount(videos.length);
  for (const [i, { title }] of videos.entries()) await expect(cards.nth(i)).toContainText(title);
  await cards.first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading').first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'PDF' }).filter({ visible: true })).toBeVisible();
  await look('demo-summary');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('demo: on a short laptop screen the creators stay above the sign-up block', async ({ page, isPhone }) => {
  test.skip(isPhone, 'a phone has no sidebar');
  await page.setViewportSize({ width: 1366, height: 600 });
  await page.goto('/demo');
  const last = page.locator('aside a[href^="/demo?creator="]').last();
  await last.scrollIntoViewIfNeeded();
  // Fails if anything is drawn over it.
  await last.click();
  await expect(page).toHaveURL(/creator=/);
});

test('the summary link of the daily email opens, a tampered one does not', async ({ page, look, lang, allow }) => {
  const { videoId } = fixtures[lang].videos[0];
  const token = generateSummaryToken(videoId);
  const response = await page.goto(`/summary/${encodeURIComponent(token)}`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await look('summary-link');

  allow(/404/);
  // The raw video id used to open the page: it must not.
  for (const wrong of [videoId, `${videoId}:${'0'.repeat(64)}`]) {
    const refused = await page.goto(`/summary/${encodeURIComponent(wrong)}`);
    expect(refused?.status()).toBe(404);
  }
  await look('not-found');
  // The header is light on this route: the page under it must be too.
  const ink = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).color);
  expect(await ink('h1')).toBe(await ink('[data-site-header]'));
});
