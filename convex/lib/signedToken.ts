"use node";

/**
 * HMAC-signed tokens — the single owner of the format, the algorithm and the
 * secret, for both the Convex crons that mint tokens and the Next.js routes
 * that verify them.
 *
 * This replaces a pair of mirrored files (`convex/lib/unsubscribeToken.ts` and
 * `src/lib/digest/unsubscribe-token.ts`) that were kept in sync by comment. A
 * signing format that lives in two places is one commit away from producing
 * tokens the other side rejects.
 *
 * Format: `payload:hmacHex`, HMAC-SHA256 keyed by `CRON_SECRET`. The payload is
 * carried in the clear — these tokens prove *authenticity*, not secrecy.
 *
 * `node:crypto` means this may only be imported from a `"use node"` Convex
 * action (the digest cron) or from Next.js, never from a default-runtime
 * Convex function.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

const ALGORITHM = "sha256";

/**
 * Domain separation: a token minted for one purpose must not verify for
 * another. Without it, an unsubscribe token would double as a valid summary
 * token for a user ID that happened to look like a video ID.
 */
export type TokenPurpose = "unsubscribe" | "summary";

function getSecret(): string {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new Error("CRON_SECRET not configured");
  return secret;
}

function digest(purpose: TokenPurpose, payload: string): string {
  return createHmac(ALGORITHM, getSecret())
    .update(`${purpose}:${payload}`)
    .digest("hex");
}

/** Mints `payload:hmacHex` for the given purpose. */
export function signToken(purpose: TokenPurpose, payload: string): string {
  return `${payload}:${digest(purpose, payload)}`;
}

/**
 * Returns the payload if the token is authentic for this purpose, else null.
 * Compares in constant time.
 */
export function verifyToken(purpose: TokenPurpose, token: string): string | null {
  const colonIndex = token.lastIndexOf(":");
  if (colonIndex === -1) return null;

  const payload = token.slice(0, colonIndex);
  const provided = token.slice(colonIndex + 1);
  if (!payload || !provided) return null;

  const expected = digest(purpose, payload);
  if (provided.length !== expected.length) return null;

  const a = Buffer.from(provided, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || a.length === 0) return null;
  if (!timingSafeEqual(a, b)) return null;

  return payload;
}

// ---------------------------------------------------------------------------
// Named uses
// ---------------------------------------------------------------------------

export function generateUnsubscribeToken(userId: string): string {
  return signToken("unsubscribe", userId);
}

export function verifyUnsubscribeToken(token: string): string | null {
  return verifyToken("unsubscribe", token);
}

/**
 * Mints the `/summary/[token]` path segment for a digest email.
 *
 * Before this existed, that route resolved its parameter as a raw YouTube video
 * ID, so every video in the database had a publicly reachable summary page at a
 * guessable address — while `CLAUDE.md` described a token table that was never
 * built. The signature is what makes the link unguessable.
 */
export function generateSummaryToken(videoId: string): string {
  return signToken("summary", videoId);
}

export function verifySummaryToken(token: string): string | null {
  return verifyToken("summary", token);
}
