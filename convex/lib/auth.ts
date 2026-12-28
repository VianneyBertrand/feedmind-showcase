import { QueryCtx, MutationCtx, ActionCtx } from "../_generated/server";
import { ConvexError } from "convex/values";

/** What `users.createProfile` answers a page left open after a deletion. */
export const ACCOUNT_GONE = "Account no longer exists";

/**
 * Get the authenticated user's ID from the Convex auth context.
 * Uses ctx.auth.getUserIdentity() which is set by Better Auth via
 * the ConvexBetterAuthProvider on the client.
 *
 * @throws ConvexError if the user is not authenticated
 */
export async function requireAuth(
  ctx: QueryCtx | MutationCtx | ActionCtx
): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("Not authenticated");
  }
  // identity.subject is the Better Auth user ID
  return identity.subject;
}

/**
 * Get the authenticated user's ID, or null if not authenticated.
 * Use this for queries that should return empty results for guests
 * instead of throwing.
 */
export async function getAuthUserId(
  ctx: QueryCtx | MutationCtx | ActionCtx
): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  return identity?.subject ?? null;
}

/**
 * Guard for server-to-server (trusted backend) Convex functions that cannot
 * rely on a user auth token — e.g. Stripe webhooks, the checkout/billing
 * routes, the digest unsubscribe route, and the summarize API's usage counter.
 *
 * These functions are `mutation`/`query` (public) because `fetchMutation`/
 * `fetchQuery` from Next.js cannot call `internalMutation`/`internalQuery`.
 * That would leave them callable by anyone from the browser (the Convex URL
 * ships in the client bundle), so they require a shared secret that only the
 * trusted Next.js backend holds (`INTERNAL_API_SECRET`).
 *
 * Throws (never silently bypasses) if the env var is missing OR the provided
 * secret does not match.
 *
 * @throws ConvexError if the secret env var is unset or the secret is invalid
 */
export function requireInternalSecret(secret: string): void {
  const expected = process.env.INTERNAL_API_SECRET;
  if (!expected) {
    throw new ConvexError(
      "INTERNAL_API_SECRET is not configured on the Convex deployment"
    );
  }
  if (secret !== expected) {
    throw new ConvexError("Invalid internal secret");
  }
}
