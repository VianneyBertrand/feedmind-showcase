"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { render } from "@react-email/render";
import { WelcomeEmail } from "../emails/welcome";
import { AccountDeletedEmail } from "../emails/account-deleted";
import { resolveLocale, t } from "../emails/i18n";

const FROM_EMAIL =
  process.env.RESEND_FROM_EMAIL || "FeedMind <hello@feedmind.app>";

async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.warn("[email] RESEND_API_KEY not configured, skipping.");
    return;
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      console.error(`[email] Resend error: ${res.status} ${await res.text()}`);
    }
  } catch (err) {
    console.error(
      "[email] Failed to send:",
      err instanceof Error ? err.message : err
    );
  }
}

export const sendWelcomeEmail = internalAction({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const userEmail: string | null = await ctx.runQuery(
      internal.auth.getUserEmail,
      { userId }
    );
    if (!userEmail) {
      console.warn(`[email] No email found for user ${userId}, skipping welcome email.`);
      return;
    }

    const profile = await ctx.runQuery(
      internal.users.getProfileInternal,
      { userId }
    );
    const locale = resolveLocale(profile?.uiLocale);
    const strings = t[locale].welcome;
    const confirmed = await ctx.runQuery(internal.auth.isEmailVerified, { userId });

    const html = await render(WelcomeEmail({ locale, mustConfirm: !confirmed }));

    await sendEmail({ to: userEmail, subject: strings.subject, html });
  },
});

export const sendDeletionEmail = internalAction({
  args: {
    email: v.string(),
    locale: v.string(),
  },
  handler: async (_ctx, { email, locale: rawLocale }) => {
    const locale = resolveLocale(rawLocale);
    const strings = t[locale].deletion;

    const html = await render(AccountDeletedEmail({ locale }));

    await sendEmail({ to: email, subject: strings.subject, html });
  },
});
