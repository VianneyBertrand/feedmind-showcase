import { resolveLocale, type EmailLocale } from "./i18n";
import { COLORS, LOGO } from "./theme";

/**
 * How long a login link stays valid, in minutes. Read by the Better Auth
 * config (`convex/auth.ts`) and by the email text, so the promise in the
 * email is the lifetime the server enforces. The email used to say 15 minutes
 * while Better Auth's default expired the link after 5.
 */
export const MAGIC_LINK_MINUTES = 15;

const strings = {
  fr: {
    subject: "Ton lien de connexion FeedMind",
    body: "Clique sur le bouton ci-dessous pour te connecter à ton compte FeedMind.",
    button: "Se connecter à FeedMind",
    expiry: (m: number) =>
      `Ce lien expire dans ${m} minutes. Si tu n'es pas à l'origine de cette demande, ignore simplement ce message.`,
  },
  en: {
    subject: "Your FeedMind login link",
    body: "Click the button below to sign in to your FeedMind account.",
    button: "Sign in to FeedMind",
    expiry: (m: number) =>
      `This link expires in ${m} minutes. If you didn't request it, you can safely ignore this email.`,
  },
} as const;

/**
 * The login email, in the language the visitor was using on the site.
 *
 * `locale` comes from the sign-in form through Better Auth's `metadata`, so it
 * is caller-supplied: anything other than "fr" or "en" falls back to English.
 */
export function magicLinkEmail(
  url: string,
  locale: unknown
): { subject: string; html: string; locale: EmailLocale } {
  const lang = resolveLocale(typeof locale === "string" ? locale : undefined);
  const s = strings[lang];
  return { subject: s.subject, html: linkEmailHtml({ ...s, url, expiry: s.expiry(MAGIC_LINK_MINUTES), lang }), locale: lang };
}

/** One sentence, one button: shared by the login email and the address check. */
export function linkEmailHtml({
  lang,
  subject,
  body,
  button,
  expiry,
  url,
}: {
  /** A screen reader picks its voice from it. */
  lang: EmailLocale;
  subject: string;
  body: string;
  button: string;
  expiry: string;
  url: string;
}): string {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${subject}</title>
</head>
<body style="margin: 0;">
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 24px;">
      <img src="${LOGO.src}" alt="${LOGO.alt}" width="${LOGO.width}" height="${LOGO.height}" style="display: block; margin-bottom: 32px;" />
      <p style="font-size: 16px; color: ${COLORS.ink}; line-height: 1.6; margin: 0 0 16px;">${body}</p>
      <a href="${url}" style="display: inline-block; background: ${COLORS.ink}; color: #fff; font-size: 14px; font-weight: 600; padding: 12px 24px; border-radius: 6px; text-decoration: none;">${button}</a>
      <p style="font-size: 13px; line-height: 1.6; color: ${COLORS.muted}; margin: 24px 0 0;">${expiry}</p>
    </div>
</body>
</html>`;
}
