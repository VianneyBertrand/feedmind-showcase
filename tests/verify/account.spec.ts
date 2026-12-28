import { readFile } from 'node:fs/promises';
import { test, expect } from './harness';
import { generateUnsubscribeToken } from '../../convex/lib/signedToken';
import fixtures from '../../src/lib/demo/content.data.json';

const PASSWORD = 'verify-password';
/** Both answer from the search cache filled by scripts/verify/seed.mjs. */
const CREATOR = {
  fr: { name: 'Balade Mentale', channelId: 'UCS_7tplUgzJG4DhA16re5Yg' },
  en: { name: 'Veritasium', channelId: 'UCHnyfMqiRRG1u-2MsSQLbXA' },
};

test('an account: sign up, choose a creator, read, keep, export, leave', async ({
  page,
  browser,
  look,
  t,
  lang,
  allow,
}, info) => {
  // The PDF is drawn without the creator's picture: the site's own policy blocks
  // the request (known gap, see the verify skill).
  allow(/yt3\.(ggpht|googleusercontent)\.com|violates the document's Content Security Policy/);
  // The whole life of an account, each screen scanned and resized: more than the usual two minutes.
  test.setTimeout(240_000);
  // New on every run: `verify.sh serve` keeps its database between two of them.
  const email = `verify-${info.project.name}-${Date.now()}@feedmind.test`;
  const creator = CREATOR[lang];
  // By title, not by count: with YouTube in reach, following a creator also
  // brings in its latest videos, which wait for a summary nobody pays for here.
  const seeded = fixtures[lang].videos.filter((video) => video.channelId === creator.channelId);
  const article = page.locator('main article');
  const seededArticle = article.filter({ hasText: seeded[0].title });
  const dialog = page.getByRole('dialog');
  const shown = (name: string | RegExp) => dialog.getByRole('button', { name }).filter({ visible: true });

  await test.step('sign up', async () => {
    await page.goto('/signup');
    await page.getByLabel(t('auth.emailLabel')).fill(email);
    await page.getByLabel(t('auth.passwordLabel')).fill(PASSWORD);
    await page.getByRole('button', { name: t('auth.signUpButton'), exact: true }).click();
    await page.waitForURL('**/onboarding');
  });

  await test.step('onboarding: find a creator, set the daily email', async () => {
    await page.getByPlaceholder(t('onboarding.searchPlaceholder')).fill(creator.name);
    await page.getByRole('button', { name: creator.name }).click();
    await look('onboarding-creators');
    await page.getByRole('button', { name: t('onboarding.continue') }).click();
    await look('onboarding-digest');
    await page.getByRole('button', { name: t('onboarding.submit') }).click();
    for (const { title } of seeded) await expect(article.filter({ hasText: title })).toBeVisible();
    await look('feed');
  });

  await test.step('read a summary, keep it, export it', async () => {
    await seededArticle.click();
    await expect(shown('PDF')).toBeVisible();
    // A keyboard must land in the summary, not stay on the card behind it.
    await expect(dialog).toBeFocused();
    await look('summary');
    await shown(t('feed.addFavorite')).click();
    await expect(shown(t('feed.removeFavorite'))).toBeVisible();

    for (const [button, signature] of [
      ['MD', '#'],
      ['PDF', '%PDF'],
    ]) {
      const [download] = await Promise.all([page.waitForEvent('download'), shown(button).click()]);
      const file = `${process.env.VERIFY_OUT}/exports/${info.project.name}-${download.suggestedFilename()}`;
      await download.saveAs(file);
      expect((await readFile(file, 'latin1')).slice(0, 200)).toContain(signature);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  await test.step('a summary opened from the keyboard gives the focus back', async () => {
    const title = seededArticle.getByRole('button', { name: seeded[0].title });
    await title.press('Enter');
    await expect(dialog).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(title).toBeFocused();
  });

  await test.step('the favorite is still there after a reload', async () => {
    await page.reload();
    await page.getByRole('link', { name: t('nav.favorites') }).filter({ visible: true }).click();
    await expect(article).toHaveCount(1);
  });

  await test.step('a failed session check does not look like being signed out', async () => {
    allow(/status of 500|Session check failed/);
    let checks = 0;
    await page.route('**/api/auth/get-session*', (route) =>
      ++checks === 1 ? route.fulfill({ status: 500, json: {} }) : route.fallback()
    );
    await page.goto('/');
    await expect(seededArticle).toBeVisible();
    expect(checks).toBeGreaterThan(1);
    await page.unroute('**/api/auth/get-session*');
  });

  await test.step('an account out of reach is said, not shown as signed out', async () => {
    let reachable = false;
    await page.route('**/api/auth/get-session*', (route) =>
      reachable ? route.fallback() : route.fulfill({ status: 500, json: {} })
    );
    await page.goto('/');
    await expect(page.getByText(t('errors.session'))).toBeVisible({ timeout: 15_000 });
    await look('session-unreachable');
    // The plan is unknown for now, not free.
    await expect(page.getByText(t('upgrade.free.name'), { exact: true }).filter({ visible: true })).toHaveCount(0);
    reachable = true;
    await expect(seededArticle).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(t('errors.session'))).toBeHidden();
    await page.unroute('**/api/auth/get-session*');
  });

  await test.step('signed in, the sign-in page goes to the feed; with a dead session, it opens', async () => {
    await page.goto('/login');
    await expect(seededArticle).toBeVisible();
    const dead = await browser.newContext();
    await dead.addCookies([{ name: 'better-auth.session_token', value: 'dead.session', url: process.env.VERIFY_URL }]);
    const deadPage = await dead.newPage();
    await deadPage.goto(`${process.env.VERIFY_URL}/login`);
    await expect(deadPage.locator('input[type="email"]')).toBeVisible();
    await dead.close();
  });

  await test.step('the daily email waits for a checked address, and the settings say so', async () => {
    await openSettings();
    await page.getByRole('button', { name: t('summary.confirmButton') }).click();
    await expect(page.getByText(t('feed.confirmSent'))).toBeVisible();
    await look('settings-confirm-email');
  });

  await test.step('unsubscribe from the daily email with the link it carries', async () => {
    const session = await (await page.request.get('/api/auth/get-session')).json();
    const token = encodeURIComponent(generateUnsubscribeToken(session.user.id));
    expect((await page.request.get(`/api/digest/unsubscribe?token=${token}`)).status()).toBe(200);
    // Not the answer of the route: the setting itself, as the account shows it.
    await openSettings();
    await expect(page.getByRole('switch', { name: t('digest.receive') })).not.toBeChecked();
    await look('settings');
  });

  await test.step('sign out, sign back in', async () => {
    await page.getByRole('button', { name: t('auth.signOut') }).click();
    await expect(page.locator('a[href="/demo"]').first()).toBeVisible();
    await signIn();
    await expect(seededArticle).toBeVisible();
  });

  await test.step('delete the account: signed out everywhere, and the login is gone', async () => {
    await openSettings();
    // The same session left open on another device, which nobody signs out.
    const otherDevice = await browser.newContext({ storageState: await page.context().storageState() });
    const otherPage = await otherDevice.newPage();
    await otherPage.goto('/profile');
    await expect(otherPage.getByRole('button', { name: t('profile.deleteAccount') })).toBeVisible();
    await page.getByRole('button', { name: t('profile.deleteAccount') }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: t('profile.deleteAction') }).click();
    await expect(page.locator('a[href="/demo"]').first()).toBeVisible();
    await otherPage.locator('a[href="/"]').filter({ visible: true }).first().click();
    await expect(otherPage.locator('a[href="/demo"]').first()).toBeVisible();
    expect(await (await otherDevice.request.get('/api/auth/get-session')).json()).toBeNull();
    await otherDevice.close();

    allow(/status of 401/); // the refused sign-in, in the browser's console
    await signIn();
    await expect(page.getByText(t('auth.invalidCredentials'))).toBeVisible();
    await look('deleted-sign-in-refused');
  });

  async function openSettings() {
    await page.goto('/');
    await page.locator('a[href="/profile"]').filter({ visible: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: t('nav.settings') })).toBeVisible();
  }

  async function signIn() {
    await page.goto('/login');
    await page.getByLabel(t('auth.emailLabel')).fill(email);
    await page.getByLabel(t('auth.passwordLabel')).fill(PASSWORD);
    await page.getByRole('button', { name: t('auth.signInButton'), exact: true }).click();
  }
});
