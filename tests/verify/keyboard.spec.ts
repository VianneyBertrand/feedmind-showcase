import type { Locator, Page } from '@playwright/test';
import { test, expect } from './harness';
import fixtures from '../../src/lib/demo/content.data.json';

/** The same seeded creators as account.spec.ts. */
const CREATOR = {
  fr: { name: 'Balade Mentale', channelId: 'UCS_7tplUgzJG4DhA16re5Yg' },
  en: { name: 'Veritasium', channelId: 'UCHnyfMqiRRG1u-2MsSQLbXA' },
};

/**
 * Tabs to it, as someone without a mouse does, then presses the key. Fails if
 * the Tab key never gets there, or if a stop on the way does not show itself.
 */
async function reach(page: Page, target: Locator, key?: string) {
  await expect(target).toBeVisible();
  for (let stop = 0; stop < 150; stop++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      if (key) await page.keyboard.press(key);
      return;
    }
    await page.keyboard.press('Tab');
    // Past the last control: the body, or the button of Next's development overlay.
    if (await page.evaluate(() => document.activeElement!.matches('body, nextjs-portal'))) continue;
    // Read once the ring has faded in.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.activeElement!;
          return getComputedStyle(el).outlineStyle === 'none' ? el.outerHTML.slice(0, 160) : 'shows';
        })
      )
      .toBe('shows');
  }
  throw new Error(`The Tab key never reaches ${target}`);
}

test('signed in, with the keyboard only', async ({ page, t, lang }, info) => {
  test.setTimeout(240_000);
  const creator = CREATOR[lang];
  const [first] = fixtures[lang].videos.filter((video) => video.channelId === creator.channelId);
  const dialog = page.getByRole('dialog');
  const confirm = page.getByRole('alertdialog');
  const button = (name: string | RegExp, scope: Page | Locator = page) =>
    scope.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
  const link = (name: string) => page.getByRole('link', { name }).filter({ visible: true }).first();
  const nav = (path: string) => page.locator(`a[href="${path}"]`).filter({ visible: true }).first();

  await test.step('sign up', async () => {
    await page.goto('/signup');
    await reach(page, page.getByLabel(t('auth.emailLabel')));
    await page.keyboard.type(`keyboard-${info.project.name}-${Date.now()}@feedmind.test`);
    await reach(page, page.getByLabel(t('auth.passwordLabel')));
    await page.keyboard.type('verify-password');
    await page.keyboard.press('Enter');
    await page.waitForURL('**/onboarding');
  });

  await test.step('onboarding', async () => {
    await reach(page, page.getByPlaceholder(t('onboarding.searchPlaceholder')));
    await page.keyboard.type(creator.name);
    await reach(page, page.getByRole('button', { name: creator.name }), 'Enter');
    await reach(page, button(t('onboarding.continue')), 'Enter');
    await reach(page, page.getByRole('switch'));
    await reach(page, button(t('onboarding.submit')), 'Enter');
    await expect(page.locator('main article').filter({ hasText: first.title })).toBeVisible();
  });

  await test.step('open a summary, keep it, export it, close it', async () => {
    const title = page.locator('main article').getByRole('button', { name: first.title });
    await reach(page, title, 'Enter');
    await expect(dialog).toBeFocused();
    await reach(page, button(t('feed.addFavorite'), dialog), 'Enter');
    await expect(button(t('feed.removeFavorite'), dialog)).toBeVisible();
    await reach(page, button('MD', dialog));
    await reach(page, button('PDF', dialog));
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(title).toBeFocused();
  });

  await test.step('favorites', async () => {
    await reach(page, link(t('nav.favorites')), 'Enter');
    await expect(page.locator('main article')).toHaveCount(1);
  });

  await test.step('stop following a creator, then follow again', async () => {
    await reach(page, nav('/creators'), 'Enter');
    const unfollow = button(`${t('creators.unfollow')} ${creator.name}`);
    await reach(page, unfollow, 'Enter');
    await page.keyboard.press('Escape');
    await expect(unfollow).toBeFocused();
    await page.keyboard.press('Enter');
    await reach(page, button(t('creators.unfollow'), confirm), 'Enter');
    await expect(unfollow).toHaveCount(0);
    await reach(page, page.locator('main input'));
    await page.keyboard.type(creator.name);
    await reach(page, button(`${t('feed.follow')} ${creator.name}`), 'Enter');
    await expect(unfollow).toBeVisible();
  });

  await test.step('settings: the daily email, its hour, the language, the account', async () => {
    await reach(page, nav('/profile'), 'Enter');
    const email = page.getByRole('switch', { name: t('digest.receive') });
    await reach(page, email, 'Space');
    await expect(email).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(email).toBeChecked();

    const hour = page.getByRole('combobox', { name: t('digest.sendHour') });
    await reach(page, hour, 'Enter');
    await expect(page.getByRole('option', { selected: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: '09:00' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(hour).toContainText('09:00');
    await expect(hour).toBeFocused();

    const language = page.getByRole('combobox', { name: t('profile.uiLocale') });
    await reach(page, language, 'Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(language).toBeFocused();

    const remove = button(t('profile.deleteAccount'));
    await reach(page, remove, 'Enter');
    await reach(page, button(t('profile.cancel'), confirm), 'Enter');
    await expect(remove).toBeFocused();
    await reach(page, link(t('profile.seePlans')), 'Enter');
    await page.waitForURL('**/pricing');
  });

  await test.step('plans, then sign out', async () => {
    await reach(page, page.getByRole('link', { name: t('upgrade.ctaPro') }));
    await page.goto('/profile');
    await reach(page, button(t('auth.signOut')), 'Enter');
    await expect(page.locator('a[href="/demo"]').first()).toBeVisible();
  });
});
