import { query, mutation, internalMutation } from "../_generated/server";
import { v } from "convex/values";
import { requireInternalSecret } from "../lib/auth";

/**
 * Public entry points here are callable from anywhere the Convex deployment URL
 * is known — and it ships in the client bundle. Every one of them is reached
 * only from the trusted Next.js backend via `fetchQuery`/`fetchMutation`, which
 * cannot call `internalQuery`/`internalMutation`; the shared secret is what
 * closes that gap. Without it, anyone could rewrite the cached content that
 * feeds the feed tiles, the public summary page and the digest emails.
 */

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const get = query({
  args: { videoId: v.string(), secret: v.string() },
  handler: async (ctx, { videoId, secret }) => {
    requireInternalSecret(secret);

    const entry = await ctx.db
      .query("thumbnailColorCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (!entry) return null;
    if (entry.expiresAt < Date.now()) return null;

    return entry.hex;
  },
});

export const set = mutation({
  args: {
    secret: v.string(),
    videoId: v.string(),
    hex: v.string(),
  },
  handler: async (ctx, { videoId, hex, secret }) => {
    requireInternalSecret(secret);

    const now = Date.now();
    const existing = await ctx.db
      .query("thumbnailColorCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        hex,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    } else {
      await ctx.db.insert("thumbnailColorCache", {
        videoId,
        hex,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    }
  },
});

export const cleanupExpired = internalMutation({
  handler: async (ctx) => {
    const now = Date.now();
    let deleted = 0;

    const expired = await ctx.db
      .query("thumbnailColorCache")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .take(500);

    for (const entry of expired) {
      await ctx.db.delete(entry._id);
      deleted++;
    }

    return deleted;
  },
});
