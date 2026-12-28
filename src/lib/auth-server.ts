import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs";
import { reportError } from "@/lib/report-error";

export const {
  handler,
  preloadAuthQuery,
  getToken,
  fetchAuthQuery,
} = convexBetterAuthNextJs({
  convexUrl: process.env.NEXT_PUBLIC_CONVEX_URL!,
  convexSiteUrl: process.env.NEXT_PUBLIC_CONVEX_SITE_URL!,
});

/**
 * `getToken` for a page: an unreachable database counts as no token, instead of
 * taking down the pages that do not need it (home, demo, legal). The browser's own
 * check then tells a signed-in user. Never in an API route: there, "could not ask"
 * must stay an error, not a guest (`resolve-caller.ts`).
 */
export async function getPageToken(): Promise<string | undefined> {
  try {
    return await getToken();
  } catch (err) {
    unstable_rethrow(err);
    console.error("[auth] Session token unreachable:", err);
    // After the answer: the page does not wait for Sentry.
    after(() => reportError(err, { route: "page", reason: "session_token_unreachable" }));
    return undefined;
  }
}

/**
 * For /login and /signup: someone who has a session goes home. When the session could
 * not be checked, the cookie decides: the home page asks again, the form never does.
 */
export async function redirectSignedIn(): Promise<void> {
  let signedIn: boolean;
  try {
    signedIn = Boolean(await getToken());
  } catch (err) {
    unstable_rethrow(err);
    // Logged and reported by the root layout, which makes the same call.
    signedIn = Boolean(getSessionCookie(await headers()));
  }
  if (signedIn) redirect("/");
}
