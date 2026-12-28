import { test, expect } from './harness';
import fixtures from '../../src/lib/demo/content.data.json';
import { getDemoCreators } from '../../src/lib/config/popular-creators';

test('a new account with nothing: every empty screen has a way on', async ({ page, look, t, lang }, info) => {
  const [creator] = getDemoCreators(lang);
  const { title } = fixtures[lang].videos.find((video) => video.channelId === creator.channel_id)!;
  const main = page.locator('main');

  await page.goto('/signup');
  await page.getByLabel(t('auth.emailLabel')).fill(`verify-empty-${info.project.name}-${Date.now()}@feedmind.test`);
  await page.getByLabel(t('auth.passwordLabel')).fill('verify-password');
  await page.getByRole('button', { name: t('auth.signUpButton'), exact: true }).click();
  await page.waitForURL('**/onboarding');
  await page.getByRole('button', { name: t('onboarding.skip') }).click();

  await expect(main.getByText(t('feed.emptyNobody'))).toBeVisible();
  await expect(main.getByText(title)).toBeVisible();
  await look('empty-feed');
  await page.goto('/?view=favorites');
  await expect(main.getByText(t('feed.noFavorites'))).toBeVisible();
  await look('empty-favorites');
  await page.goto('/?view=search');
  await expect(main.getByText(t('feed.searchIntro'))).toBeVisible();
  await look('empty-search');
  await page.goto('/creators');
  await expect(main.getByText(title)).toBeVisible();
  await look('empty-creators');

  // One tap, and the feed is no longer empty.
  await page.goto('/');
  await main.getByRole('button', { name: `${t('feed.follow')} ${creator.channel_name}` }).click();
  await expect(main.locator('article').filter({ hasText: title })).toBeVisible();
});
