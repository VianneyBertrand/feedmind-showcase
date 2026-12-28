import { query, mutation, internalMutation, internalQuery } from "../_generated/server";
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
      .query("transcriptCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (!entry) return null;
    if (entry.expiresAt < Date.now()) return null;

    return {
      transcript: entry.transcript,
      language: entry.language ?? null,
    };
  },
});

export const set = mutation({
  args: {
    secret: v.string(),
    videoId: v.string(),
    transcript: v.string(),
    language: v.optional(v.string()),
  },
  handler: async (ctx, { videoId, transcript, language, secret }) => {
    requireInternalSecret(secret);

    const now = Date.now();
    const existing = await ctx.db
      .query("transcriptCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        transcript,
        language,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    } else {
      await ctx.db.insert("transcriptCache", {
        videoId,
        transcript,
        language,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    }
  },
});

// Internal versions for use from Convex actions
export const getInternal = internalQuery({
  args: { videoId: v.string() },
  handler: async (ctx, { videoId }) => {
    const entry = await ctx.db
      .query("transcriptCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (!entry) return null;
    if (entry.expiresAt < Date.now()) return null;

    return {
      transcript: entry.transcript,
      language: entry.language ?? null,
    };
  },
});

export const setInternal = internalMutation({
  args: {
    videoId: v.string(),
    transcript: v.string(),
    language: v.optional(v.string()),
  },
  handler: async (ctx, { videoId, transcript, language }) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("transcriptCache")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        transcript,
        language,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    } else {
      await ctx.db.insert("transcriptCache", {
        videoId,
        transcript,
        language,
        cachedAt: now,
        expiresAt: now + THIRTY_DAYS_MS,
      });
    }
  },
});

/**
 * Transcripts are long (about 70 KB each) and deleting one means reading it.
 * Convex refuses a function that reads 16 MB, and its free plan allows 1 GB of
 * reads and writes a month: taking 500 rows at once failed every night, and
 * still used half of that. About 0.5 MB expires a day, so 2 MB a night
 * keeps up and works through the backlog.
 */
const CLEANUP_MAX_CHARS = 2_000_000;

export const cleanupExpired = internalMutation({
  handler: async (ctx) => {
    let deleted = 0;
    let read = 0;

    // Row by row, unlike `.take()`, so that it stops on size and not on a count.
    const expired = ctx.db
      .query("transcriptCache")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", Date.now()));
    for await (const entry of expired) {
      await ctx.db.delete(entry._id);
      deleted++;
      read += entry.transcript.length;
      if (read >= CLEANUP_MAX_CHARS) break;
    }

    return deleted;
  },
});
