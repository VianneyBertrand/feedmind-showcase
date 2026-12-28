import { query, mutation, internalMutation, internalQuery } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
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

/**
 * Summaries do not expire, and this is the one table here that does not.
 *
 * The name says cache; the economics say otherwise. A summary is a pure function
 * of a transcript, a prompt and a model, and none of the three changes — the
 * video is immutable. Deleting the row after 30 days meant paying Claude again
 * to regenerate byte-identical text, and meant a digest email older than a month
 * linked to a page that had to rebuild its own content in the reader's browser.
 * The usual counter-argument — "expiry is how a prompt change gets re-applied" —
 * is already answered by `rawContent`, which is stored precisely so the split
 * rule can be re-run over the whole stock without another API call.
 *
 * Transcripts, search results and thumbnail colours keep their TTL: those are
 * bulky and genuinely derivable again. This one is the only copy of something
 * that was paid for.
 */

// Legacy summary lookup (format-based)
export const get = query({
  args: {
    secret: v.string(),
    videoId: v.string(),
    format: v.string(),
    depth: v.string(),
    language: v.string(),
  },
  handler: async (ctx, { videoId, format, depth, language, secret }) => {
    requireInternalSecret(secret);

    const entry = await ctx.db
      .query("summaryCache")
      .withIndex("by_videoId_format_depth_language", (q) =>
        q
          .eq("videoId", videoId)
          .eq("format", format)
          .eq("depth", depth)
          .eq("language", language)
      )
      .first();

    if (!entry) return null;

    return { summary: entry.summary };
  },
});

// Lookup by videoId + depth only (for /api/summary/cached)
export const getByVideoId = query({
  args: {
    secret: v.string(),
    videoId: v.string(),
    depth: v.string(),
  },
  handler: async (ctx, { videoId, depth, secret }) => {
    requireInternalSecret(secret);

    const entry = await ctx.db
      .query("summaryCache")
      .withIndex("by_videoId_depth", (q) =>
        q.eq("videoId", videoId).eq("depth", depth)
      )
      .first();

    if (!entry) return null;

    return { summary: entry.summary };
  },
});

// Internal version of getByVideoId (for cron actions)
export const getByVideoIdInternal = internalQuery({
  args: {
    videoId: v.string(),
    depth: v.string(),
  },
  handler: async (ctx, { videoId, depth }) => {
    const entry = await ctx.db
      .query("summaryCache")
      .withIndex("by_videoId_depth", (q) =>
        q.eq("videoId", videoId).eq("depth", depth)
      )
      .first();

    if (!entry) return null;

    return { summary: entry.summary };
  },
});

/**
 * Writes the one summary a video has at a given depth.
 *
 * Looked up by video and depth, exactly as the readers do. Matching on the
 * format as well left rows from the old `adaptive` format in place and added a
 * second row behind them, which no reader ever reached.
 */
async function saveSummary(
  ctx: MutationCtx,
  row: {
    videoId: string;
    format: string;
    depth: string;
    language: string;
    summary: string;
  }
) {
  const data = { ...row, cachedAt: Date.now() };
  const existing = await ctx.db
    .query("summaryCache")
    .withIndex("by_videoId_depth", (q) =>
      q.eq("videoId", row.videoId).eq("depth", row.depth)
    )
    .first();

  if (existing) {
    await ctx.db.patch(existing._id, data);
  } else {
    await ctx.db.insert("summaryCache", data);
  }
}

export const set = mutation({
  args: {
    secret: v.string(),
    videoId: v.string(),
    format: v.string(),
    depth: v.string(),
    language: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, { secret, ...row }) => {
    requireInternalSecret(secret);
    await saveSummary(ctx, row);
  },
});

// Store a summary from Convex actions (crons). Internal mirror of `set`:
// v1 has a single format, so cron and client write and read the same row,
// whatever produced it.
export const setInternal = internalMutation({
  args: {
    videoId: v.string(),
    depth: v.string(),
    language: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, row) => {
    await saveSummary(ctx, { ...row, format: "combined" });
  },
});
