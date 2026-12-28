import { query, internalQuery, internalMutation, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { AUTO_SUMMARY_MAX_AGE_MS } from "./lib/summaryState";
import { parseIsoDuration } from "./lib/readingTime";

// Get a video by its YouTube video ID
export const getByVideoId = query({
  args: { videoId: v.string() },
  handler: async (ctx, { videoId }) => {
    return ctx.db
      .query("videos")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();
  },
});

// Insert or update a batch of videos (upsert pattern, for RSS/cron)
export const insertBatch = internalMutation({
  args: {
    videos: v.array(
      v.object({
        channelId: v.string(),
        videoId: v.string(),
        title: v.string(),
        publishedAt: v.optional(v.string()),
        thumbnailUrl: v.optional(v.string()),
        type: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, { videos }) => {
    const newVideoIds: string[] = [];

    for (const video of videos) {
      const existing = await ctx.db
        .query("videos")
        .withIndex("by_videoId", (q) => q.eq("videoId", video.videoId))
        .first();

      if (existing) {
        await ctx.db.patch(existing._id, {
          title: video.title,
          thumbnailUrl: video.thumbnailUrl,
          type: video.type,
        });
      } else {
        await ctx.db.insert("videos", {
          ...video,
          summarizeStatus: "pending",
          summarizeAttempts: 0,
        });
        newVideoIds.push(video.videoId);
      }
    }

    return newVideoIds;
  },
});

// Internal: get recent videos by channels (for digest cron)
export const getRecentByChannels = internalQuery({
  args: {
    channelIds: v.array(v.string()),
    since: v.string(), // ISO timestamp
    limit: v.number(),
  },
  handler: async (ctx, { channelIds, since, limit }) => {
    const allVideos = [];
    for (const channelId of channelIds) {
      const videos = await ctx.db
        .query("videos")
        .withIndex("by_channelId_publishedAt", (q) =>
          q.eq("channelId", channelId)
        )
        .collect();
      allVideos.push(...videos);
    }

    return allVideos
      .filter((v) => v.publishedAt && v.publishedAt >= since)
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .slice(0, limit);
  },
});

// Update summarization status for a video
export const updateSummarizeStatus = internalMutation({
  args: {
    videoId: v.string(),
    status: v.string(),
    error: v.optional(v.string()),
    /** False when the failure is not the video's: see lib/summarizeFailure.ts. */
    countsAsAttempt: v.optional(v.boolean()),
  },
  handler: async (ctx, { videoId, status, error, countsAsAttempt = true }) => {
    const video = await ctx.db
      .query("videos")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    if (!video) return;

    await ctx.db.patch(video._id, {
      summarizeStatus: status,
      summarizeError: error,
      summarizeAttempts: (video.summarizeAttempts ?? 0) + (status === "failed" && countsAsAttempt ? 1 : 0),
    });
  },
});

// One-off: mark all currently-failed videos as non-retryable so the retry
// cron skips them. Used to freeze legacy failures when rotating transcript
// providers or proxies, to avoid burning the new provider's quota on a
// historical backlog.
export const skipLegacyFailures = internalMutation({
  args: {},
  handler: async (ctx) => {
    const failed = await ctx.db
      .query("videos")
      .withIndex("by_summarizeStatus", (q) => q.eq("summarizeStatus", "failed"))
      .collect();

    let updated = 0;
    for (const v of failed) {
      if ((v.summarizeAttempts ?? 0) < 99) {
        await ctx.db.patch(v._id, { summarizeAttempts: 99 });
        updated++;
      }
    }
    return { scanned: failed.length, updated };
  },
});

// Unfreeze the N most recently-created failed videos so the retry cron
// (or a manual run) can re-attempt them.
export const unfreezeRecentFailures = internalMutation({
  args: { limit: v.number() },
  handler: async (ctx, { limit }) => {
    const failed = await ctx.db
      .query("videos")
      .withIndex("by_summarizeStatus", (q) => q.eq("summarizeStatus", "failed"))
      .collect();

    const mostRecent = failed
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, limit);

    for (const v of mostRecent) {
      await ctx.db.patch(v._id, {
        summarizeStatus: "pending",
        summarizeAttempts: 0,
        summarizeError: undefined,
      });
    }
    return { unfrozen: mostRecent.length };
  },
});

// Get videos that failed summarization and can be retried
export const getFailedVideos = internalQuery({
  args: { maxAttempts: v.number(), limit: v.number(), channelIds: v.array(v.string()) },
  handler: async (ctx, { maxAttempts, limit, channelIds }) => {
    const allowed = new Set(channelIds);
    const failed = await ctx.db
      .query("videos")
      // The age is part of the range, not a filter after it: failures are kept for
      // good, and reading them all every 2 hours used 5 MB a day.
      .withIndex("by_summarizeStatus", (q) =>
        q
          .eq("summarizeStatus", "failed")
          .gte("_creationTime", Date.now() - AUTO_SUMMARY_MAX_AGE_MS)
      )
      .collect();

    return failed
      .filter((v) => (v.summarizeAttempts ?? 0) < maxAttempts)
      .filter((v) => allowed.has(v.channelId))
      .slice(0, limit);
  },
});

// ---------------------------------------------------------------------------
// Video length
// ---------------------------------------------------------------------------

/** The YouTube Data API takes 50 ids per call, for one quota unit. */
const YOUTUBE_IDS_PER_CALL = 50;
const DURATION_PAGE_SIZE = 100;

/** One page of videos, most recent first, keeping those without a length. */
export const missingDurations = internalQuery({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db
      .query("videos")
      .withIndex("by_publishedAt")
      .order("desc")
      .paginate({ cursor: cursor ?? null, numItems: DURATION_PAGE_SIZE });
    return {
      videoIds: page.page.filter((v) => v.durationSeconds === undefined).map((v) => v.videoId),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

export const setDurations = internalMutation({
  args: {
    durations: v.array(v.object({ videoId: v.string(), seconds: v.number() })),
  },
  handler: async (ctx, { durations }) => {
    for (const { videoId, seconds } of durations) {
      const video = await ctx.db
        .query("videos")
        .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
        .first();
      if (video) await ctx.db.patch(video._id, { durationSeconds: seconds });
    }
  },
});

/**
 * Fills in the missing lengths for one page of videos.
 *
 * The RSS feed carries no length, so the fetch cron runs this on the most
 * recent page after each pass; a live stream is asked again until it ends.
 * To cover older videos, run it by hand and pass `cursor` back until `done`.
 */
export const fillDurations = internalAction({
  args: { cursor: v.optional(v.string()) },
  handler: async (
    ctx,
    { cursor }
  ): Promise<{ missing: number; filled: number; cursor: string; done: boolean }> => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) throw new Error("YOUTUBE_API_KEY not configured in Convex environment.");

    const page: { videoIds: string[]; cursor: string; done: boolean } = await ctx.runQuery(
      internal.videos.missingDurations,
      { cursor }
    );

    const durations: { videoId: string; seconds: number }[] = [];
    for (let i = 0; i < page.videoIds.length; i += YOUTUBE_IDS_PER_CALL) {
      const ids = page.videoIds.slice(i, i + YOUTUBE_IDS_PER_CALL).join(",");
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(ids)}&key=${apiKey}`,
        { signal: AbortSignal.timeout(10_000) }
      );
      // Status only: the URL carries the API key.
      if (!res.ok) throw new Error(`[videos] YouTube duration lookup returned ${res.status}`);

      const data = (await res.json()) as {
        items?: { id: string; contentDetails?: { duration?: string } }[];
      };
      for (const item of data.items ?? []) {
        const seconds = parseIsoDuration(item.contentDetails?.duration ?? "");
        if (seconds !== null) durations.push({ videoId: item.id, seconds });
      }
    }

    if (durations.length > 0) {
      await ctx.runMutation(internal.videos.setDurations, { durations });
    }
    return {
      missing: page.videoIds.length,
      filled: durations.length,
      cursor: page.cursor,
      done: page.done,
    };
  },
});

/**
 * By hand: drops a summary written from a transcript that held no speech.
 *
 * `fetchTranscript` refuses those now, but the rows written before still show
 * "no usable content" as if it were a takeaway. The video becomes
 * "summary unavailable" and is not retried: its captions will not change.
 */
export const discardSummary = internalMutation({
  args: { videoId: v.string() },
  handler: async (ctx, { videoId }) => {
    const video = await ctx.db
      .query("videos")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();
    if (!video) throw new Error(`Unknown video: ${videoId}`);

    const summaries = await ctx.db
      .query("summaryCache")
      .withIndex("by_videoId_depth", (q) => q.eq("videoId", videoId))
      .collect();
    for (const row of summaries) await ctx.db.delete(row._id);

    await ctx.db.patch(video._id, {
      summarizeStatus: "failed",
      summarizeError: "no speech in the transcript",
      summarizeAttempts: 99,
    });
    return { deleted: summaries.length };
  },
});
