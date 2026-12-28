import { readFile } from 'node:fs/promises';
import { test, expect } from './harness';
import { t as emailTexts } from '../../emails/i18n';

/** Rendered from the real templates by scripts/verify/render-emails.mjs. */
const read = (name: string, lang: string) => readFile(`${process.env.VERIFY_OUT}/emails/${name}-${lang}.html`, 'utf8');

for (const name of ['welcome', 'deletion'] as const) {
  test(`the ${name} email`, async ({ page, look, lang }) => {
    await page.setContent(await read(name, lang));
    const { subject, ...texts } = emailTexts[lang][name];
    expect(subject).toBeTruthy(); // shown by the mailbox, not in the email itself
    for (const text of Object.values(texts).flat()) await expect(page.getByText(text, { exact: true }).last()).toBeVisible();
    await look(`${name}-email`, { email: true });
  });
}

test('the welcome email of a checked address', async ({ page, look, lang }) => {
  await page.setContent(await read('welcome-confirmed', lang));
  const { confirmStep, steps } = emailTexts[lang].welcome;
  await expect(page.getByText(steps[0])).toBeVisible();
  await expect(page.getByText(confirmStep)).toHaveCount(0);
  await look('welcome-confirmed-email', { email: true });
});

test('the login email', async ({ page, look, lang }) => {
  await page.setContent(await read('login', lang));
  const button = page.getByRole('link', { name: lang === 'fr' ? 'Se connecter à FeedMind' : 'Sign in to FeedMind' });
  await expect(button).toHaveAttribute('href', 'http://localhost/login-link');
  await look('login-email', { email: true });
});

test('the email that checks an address', async ({ page, look, lang }) => {
  await page.setContent(await read('confirm', lang));
  const button = page.getByRole('link', { name: lang === 'fr' ? 'Confirmer mon adresse' : 'Confirm my address' });
  await expect(button).toHaveAttribute('href', 'http://localhost/confirm-link');
  await look('confirm-email', { email: true });
});
