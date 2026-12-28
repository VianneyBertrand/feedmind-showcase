import { test, expect, loggedLink } from './harness';

test('the login link: ask for it, open it, be signed in, once only', async ({ page, look, t }, info) => {
  const email = `verify-link-${info.project.name}-${Date.now()}@feedmind.test`;
  await page.goto('/login');
  await page.getByRole('button', { name: t('auth.useMagicLink') }).click();
  await page.getByLabel(t('auth.emailLabel')).fill(email);
  await page.getByRole('button', { name: t('auth.magicLinkButton') }).click();
  await expect(page.getByText(t('auth.magicLinkSent'))).toBeVisible();
  await look('login-link-sent');

  const link = await loggedLink('Magic Link', email);
  expect(link).toContain('/magic-link/verify');

  const signedInAs = async () => (await (await page.request.get('/api/auth/get-session')).json())?.user.email;
  await page.goto(link);
  await page.waitForURL('**/onboarding'); // a new address: the link creates the account
  expect(await signedInAs()).toBe(email);

  await page.context().clearCookies();
  await page.goto(link);
  expect(await signedInAs()).toBeUndefined();
});

test('Google: the button leaves with the right return address', async ({ page, t }) => {
  await page.goto('/login');
  // `isolate` stops the request before it reaches Google.
  const [request] = await Promise.all([
    page.waitForRequest(/^https:\/\/accounts\.google\.com\//),
    page.getByRole('button', { name: t('auth.googleButton') }).click(),
  ]);
  const sent = new URL(request.url()).searchParams;
  expect(sent.get('redirect_uri')).toBe(`${process.env.VERIFY_URL}/api/auth/callback/google`);
  expect(sent.get('client_id')).toBe('verify'); // GOOGLE_CLIENT_ID in scripts/verify.sh
  expect(sent.get('scope')).toContain('email');
});

test('what is typed while the sign-up page is still loading stays', async ({ page, t }) => {
  // The scripts wait until the fields are filled, as on a slow phone network.
  let release = () => {};
  const typed = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await typed;
    await route.continue();
  });
  await page.goto('/signup', { waitUntil: 'commit' });
  const email = page.getByLabel(t('auth.emailLabel'));
  const password = page.getByLabel(t('auth.passwordLabel'));
  await email.fill('early@feedmind.test');
  await password.fill('verify-password');
  // Sent now, by the browser itself, the form would put the password in the address bar.
  await password.press('Enter');
  await expect(page.getByRole('button', { name: t('auth.signUpButton'), exact: true })).toBeDisabled();
  expect(new URL(page.url()).search).toBe('');
  release();
  await page.waitForLoadState('networkidle');
  await expect(email).toHaveValue('early@feedmind.test');
  await expect(password).toHaveValue('verify-password');
});
