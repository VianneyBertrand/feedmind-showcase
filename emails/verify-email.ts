import { resolveLocale } from "./i18n";
import { linkEmailHtml } from "./magic-link";

/** How long the link that checks an address stays valid. Read by the Better Auth config and by the email. */
export const VERIFY_EMAIL_HOURS = 24;

const strings = {
  fr: {
    subject: "Confirme ton adresse email",
    body: "Clique sur le bouton ci-dessous pour confirmer ton adresse. FeedMind pourra alors résumer les nouvelles vidéos de tes créateurs.",
    button: "Confirmer mon adresse",
    expiry: `Ce lien expire dans ${VERIFY_EMAIL_HOURS} heures. Si tu n'as pas créé de compte FeedMind, ignore simplement ce message.`,
  },
  en: {
    subject: "Confirm your email address",
    body: "Click the button below to confirm your address. FeedMind can then summarize new videos from your creators.",
    button: "Confirm my address",
    expiry: `This link expires in ${VERIFY_EMAIL_HOURS} hours. If you didn't create a FeedMind account, you can safely ignore this email.`,
  },
} as const;

/** `locale` comes from a request header: anything other than "fr" or "en" falls back to English. */
export function verifyEmail(url: string, locale: string | null | undefined): { subject: string; html: string } {
  const lang = resolveLocale(locale ?? undefined);
  const s = strings[lang];
  return { subject: s.subject, html: linkEmailHtml({ ...s, url, lang }) };
}
