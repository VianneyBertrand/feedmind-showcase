#!/usr/bin/env node
/**
 * Writes the welcome, login, address check and account deletion emails of `scripts/verify.sh`,
 * in French and in English, into the folder given as argument.
 *
 * They come from the real templates. Rendered here and not in the browser test:
 * Playwright compiles JSX to its own format, which React cannot render.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { render } from '@react-email/render';
import { runnerImport } from 'vite';

const out = process.argv[2];
if (!out) throw new Error('Usage: render-emails.mjs <output folder>');

const emails = path.resolve(import.meta.dirname, '../../emails');
const load = async (file) =>
  (await runnerImport(path.join(emails, file), { configFile: false, logLevel: 'error' })).module;
const [{ WelcomeEmail }, { AccountDeletedEmail }, { magicLinkEmail }, { verifyEmail }] = await Promise.all(
  ['welcome.tsx', 'account-deleted.tsx', 'magic-link.ts', 'verify-email.ts'].map(load)
);

await mkdir(out, { recursive: true });
for (const locale of ['fr', 'en']) {
  const html = {
    welcome: await render(WelcomeEmail({ locale, mustConfirm: true })),
    'welcome-confirmed': await render(WelcomeEmail({ locale, mustConfirm: false })),
    deletion: await render(AccountDeletedEmail({ locale })),
    confirm: verifyEmail('http://localhost/confirm-link', locale).html,
    login: magicLinkEmail('http://localhost/login-link', locale).html,
  };
  for (const [name, content] of Object.entries(html)) await writeFile(path.join(out, `${name}-${locale}.html`), content);
}
