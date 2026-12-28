import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { components } from "./_generated/api";
import { DataModel } from "./_generated/dataModel";
import { query, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { betterAuth } from "better-auth/minimal";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { magicLink } from "better-auth/plugins";
import authConfig from "./auth.config";
import { getAuthUserId } from "./lib/auth";
import { MAGIC_LINK_MINUTES, magicLinkEmail } from "../emails/magic-link";
import { CONFIRM_OTHER_ACCOUNT, CONFIRM_SIGNED_OUT, LOCALE_HEADER } from "../emails/confirm-link";
import { VERIFY_EMAIL_HOURS, verifyEmail } from "../emails/verify-email";

const siteUrl = process.env.SITE_URL!;

/** A copy that runs on someone's own computer, such as the one of scripts/verify.sh. */
export function isLocalSite(url: string | undefined): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url ?? "");
}

/**
 * Sends an email whose button is a link to this account. Throws when Resend
 * refuses: the form used to say "check your email" for an email never sent.
 * Without a key, only a local copy writes the link in its log: whoever reads
 * it can sign in as that person.
 */
export async function sendLinkEmail(
  name: "Magic Link" | "Verify Email",
  to: string,
  url: string,
  { subject, html }: { subject: string; html: string }
) {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    if (!isLocalSite(process.env.SITE_URL)) {
      console.error(`[auth] RESEND_API_KEY not configured: ${name} email not sent.`);
      throw new Error(`${name} email could not be sent (no email key)`);
    }
    console.warn(`[auth] RESEND_API_KEY not configured, logging the ${name} URL instead.`);
    console.log(`[${name}] ${to}: ${url}`);
    return;
  }
  const from = process.env.RESEND_FROM_EMAIL || "FeedMind <hello@feedmind.app>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    console.error(`[auth] Resend error on ${name}:`, await res.text());
    throw new Error(`${name} email could not be sent (Resend ${res.status})`);
  }
}

/**
 * The address a confirmation link was made for, or null. Read without checking
 * the signature: Better Auth does that right after, this only compares it.
 */
export function emailInToken(token: unknown): string | null {
  try {
    const payload = String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { email } = JSON.parse(atob(payload)) as { email?: unknown };
    return typeof email === "string" ? email.toLowerCase() : null;
  } catch {
    // Not a token of ours: matches nobody.
    return null;
  }
}

// The component client has methods needed for integrating Convex with Better Auth
export const authComponent = createClient<DataModel>(components.betterAuth);

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  return betterAuth({
    baseURL: siteUrl,
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
    },
    // A password proves nothing about the address, and no summary is paid for
    // before it is checked (/api/summarize, convex/lib/verifiedChannels.ts).
    // The login link and Google check it by themselves.
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: VERIFY_EMAIL_HOURS * 60 * 60,
      sendVerificationEmail: async ({ user, url }, request) => {
        await sendLinkEmail("Verify Email", user.email, url, verifyEmail(url, request?.headers.get(LOCALE_HEADER)));
      },
    },
    hooks: {
      // The link that checks an address only works for whoever is signed in to
      // that account. Otherwise a stranger could sign up with your address and
      // a password of theirs, and your click on the email would hand them a
      // checked account in your name.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/verify-email") return;
        const session = await getSessionFromCtx(ctx);
        if (!session) throw ctx.redirect(`${siteUrl}/login?error=${CONFIRM_SIGNED_OUT}`);
        if (session.user.email.toLowerCase() !== emailInToken(ctx.query?.token)) {
          throw ctx.redirect(`${siteUrl}/?error=${CONFIRM_OTHER_ACCOUNT}`);
        }
      }),
    },
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      },
    },
    plugins: [
      convex({ authConfig }),
      magicLink({
        expiresIn: MAGIC_LINK_MINUTES * 60,
        sendMagicLink: async ({ email, url, metadata }) => {
          // The sign-in form sends the site's language as metadata.locale.
          await sendLinkEmail("Magic Link", email, url, magicLinkEmail(url, metadata?.locale));
        },
      }),
    ],
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh every 24h
    },
    trustedOrigins: [
      siteUrl,
      // Support both www and non-www
      ...(siteUrl.includes('://www.')
        ? [siteUrl.replace('://www.', '://')]
        : [`${siteUrl.replace('://', '://www.')}`]),
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3002',
    ],
  });
};

// Get the current authenticated user, or null when nobody is signed in.
//
// `getAuthUser` throws `ConvexError("Unauthenticated")` on a missing session —
// which logged an error in Convex on *every* anonymous landing page hit, since
// `src/app/page.tsx` resolves the user server-side before deciding between the
// landing and the feed. Being signed out is a normal state here, not an error,
// so we use the component's non-throwing variant. All callers already branch on
// a falsy result.
//
// `userId` is set here, explicitly, and is the id every other function in this
// backend keys on (`getAuthUserId`, hence `userProfiles.userId`). The Better
// Auth document does declare a `userId` field, but it is optional and nothing
// writes it: no row has one. Five server call sites read it anyway behind an
// `as string` cast, sent `{}` to `users.getProfile` and failed on argument
// validation. Keep the type a plain `string` so the next such read is a
// compile error rather than a cast.
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const userId = await getAuthUserId(ctx);
    if (!user || !userId) return null;
    return { ...user, userId };
  },
});

// Internal: get user email by userId (for cron/digest)
export const getUserEmail = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    // Better Auth stores users in its component tables
    // We query via the component helper
    const user = await authComponent.getAnyUserById(ctx, userId);
    return user?.email ?? null;
  },
});

// Internal: has this account proven that its address is its own?
export const isEmailVerified = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const user = await authComponent.getAnyUserById(ctx, userId);
    return user?.emailVerified === true;
  },
});
