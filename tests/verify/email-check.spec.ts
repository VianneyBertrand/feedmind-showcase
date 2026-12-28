import { test, expect, loggedLink } from './harness';
import fixtures from '../../src/lib/demo/content.data.json';

const CREATOR = { fr: 'Balade Mentale', en: 'Veritasium' };
const CHANNEL = { fr: 'UCS_7tplUgzJG4DhA16re5Yg', en: 'UCHnyfMqiRRG1u-2MsSQLbXA' };
/** No such video: once allowed, the request stops at the transcript, before any paid call. */
const UNKNOWN_VIDEO = 'verify00000';

test('a new summary waits for a checked email', async ({ page, look, t, lang, allow }, info) => {
  allow(/status of (403|404|429|500|502)/); // the refusals below, and a video that does not exist
  const email = `verify-check-${info.project.name}-${Date.now()}@feedmind.test`;
  const title = fixtures[lang].videos.find((video) => video.channelId === CHANNEL[lang])!.title;

  await page.goto('/signup');
  await page.getByLabel(t('auth.emailLabel')).fill(email);
  await page.getByLabel(t('auth.passwordLabel')).fill('verify-password');
  await page.getByRole('button', { name: t('auth.signUpButton'), exact: true }).click();
  await page.waitForURL('**/onboarding');
  await loggedLink('Verify Email', email); // sent at sign-up
  await page.getByPlaceholder(t('onboarding.searchPlaceholder')).fill(CREATOR[lang]);
  await page.getByRole('button', { name: CREATOR[lang] }).click();
  await page.getByRole('button', { name: t('onboarding.continue') }).click();
  await page.getByRole('button', { name: t('onboarding.submit') }).click();
  const tile = page.locator('main article').filter({ hasText: title });
  await expect(tile).toBeVisible();

  // Every video of the test data has its summary. Asked for another one, the
  // real server answers: only the video's id is changed on the way.
  await page.route('**/api/summary/cached*', (route) => route.fulfill({ status: 404, json: {} }));
  await page.route('**/api/summarize', (route) =>
    route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), videoId: UNKNOWN_VIDEO }) })
  );

  const dialog = page.getByRole('dialog');
  await tile.click();
  await expect(dialog.getByText(t('summary.confirmTitle'))).toBeVisible();
  await look('confirm-needed');
  await dialog.getByRole('button', { name: t('summary.confirmButton') }).click();
  await expect(dialog.getByText(t('summary.confirmSent'))).toBeVisible();
  await look('confirm-sent');

  // Opened by someone who is not signed in to that account: it confirms
  // nothing, or a stranger could sign up with your address and use your click.
  const link = await loggedLink('Verify Email', email, 2);
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByText(t('auth.confirmSignedOut'))).toBeVisible();
  await look('confirm-signed-out');
  await page.getByLabel(t('auth.emailLabel')).fill(email);
  await page.getByLabel(t('auth.passwordLabel')).fill('verify-password');
  await page.getByRole('button', { name: t('auth.signInButton'), exact: true }).click();
  await expect(tile).toBeVisible();
  const confirmed = async () => (await (await page.request.get('/api/auth/get-session')).json()).user.emailVerified;
  expect(await confirmed()).toBe(false);

  // A damaged link says so, and confirms nothing either.
  await page.goto(link.replace(/(token=[^&]+)[^&]&/, '$1.&'));
  await expect(page.getByText(t('auth.confirmExpired'))).toBeVisible();
  expect(await confirmed()).toBe(false);

  await page.goto(link);
  await expect(tile).toBeVisible();
  expect(await confirmed()).toBe(true);

  const [answer] = await Promise.all([page.waitForResponse('**/api/summarize'), tile.click()]);
  expect(answer.status()).not.toBe(403);
  await expect(dialog.getByText(t('summary.confirmTitle'))).toBeHidden();
});
