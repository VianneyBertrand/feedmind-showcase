import { NextRequest, NextResponse } from 'next/server';
import { verifyUnsubscribeToken } from '../../../../../convex/lib/signedToken';
import { fetchMutation } from 'convex/nextjs';
import { api } from '../../../../../convex/_generated/api';
import { reportError } from '@/lib/report-error';
import { detectHeaderLanguage } from '@/lib/i18n/detect';
import { translations, type Locale } from '@/lib/i18n/translations';

/**
 * The page this route returns is the only screen a reader sees after clicking
 * "Unsubscribe" in the digest — and the digest itself is already sent in the
 * reader's language. It was hardcoded English, so a French subscriber was
 * answered in English at the one moment they had asked for less from us.
 * There is no session here (the link is opened from a mail client, often
 * signed out), so the language comes from `Accept-Language`.
 */
export async function GET(request: NextRequest) {
  return unsubscribe(request);
}

/**
 * The "Unsubscribe" button of the mail app itself: the digest announces it
 * (`List-Unsubscribe-Post`), so it posts to the same address. Without this it
 * got a 405 and the emails kept coming.
 */
export async function POST(request: NextRequest) {
  return unsubscribe(request);
}

async function unsubscribe(request: NextRequest) {
  const locale = detectHeaderLanguage(request.headers.get('accept-language'));
  const copy = translations[locale].unsubscribePage;

  const token = request.nextUrl.searchParams.get('token');

  if (!token) {
    return htmlResponse(locale, copy.invalidTitle, copy.invalidMessage, 400);
  }

  const userId = verifyUnsubscribeToken(token);

  if (!userId) {
    return htmlResponse(locale, copy.invalidTitle, copy.expiredMessage, 400);
  }

  try {
    await fetchMutation(api.digest.disableByUserId, {
      userId,
      secret: process.env.INTERNAL_API_SECRET ?? '',
    });
  } catch (err) {
    // Said on the page: a reader who thinks they left and gets the next email
    // marks it as spam.
    console.error('[digest/unsubscribe]', err);
    await reportError(err, { route: 'digest/unsubscribe', reason: 'unsubscribe_failed' });
    return htmlResponse(locale, copy.failedTitle, copy.failedMessage, 500);
  }

  return htmlResponse(locale, copy.doneTitle, copy.doneMessage, 200);
}

function htmlResponse(locale: Locale, title: string, message: string, status: number) {
  return new NextResponse(buildHtmlPage(locale, title, message), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

function escapeHtml(text: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

function buildHtmlPage(locale: Locale, title: string, message: string): string {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — FeedMind</title>
  <style>
    body { margin: 0; padding: 0; background: #f4f4f5; font-family: Arial, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 12px; border: 1px solid #e4e4e7; padding: 48px 40px; max-width: 420px; text-align: center; }
    .logo { font-size: 22px; letter-spacing: -0.5px; margin-bottom: 24px; }
    .logo b { color: #09090b; } .logo span { color: #71717a; font-weight: 400; }
    h1 { font-size: 20px; color: #09090b; margin: 0 0 12px; }
    p { font-size: 15px; color: #52525b; line-height: 1.6; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo"><b>FEED</b><span>Mind</span></div>
    <h1>${safeTitle}</h1>
    <p>${safeMessage}</p>
  </div>
</body>
</html>`;
}
