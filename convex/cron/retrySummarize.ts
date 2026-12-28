"use node";

import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  chunkVideoIds,
  AUTOSUMMARIZE_STAGGER_MS,
} from "../lib/summarizeScheduling";
import { skipCron } from "../lib/cronGuard";

const MAX_ATTEMPTS = 3;
// Failed videos to retry per run.
const MAX_RETRY_BATCH = 10;
// Pending/processing videos to unstick per run.
const MAX_STALE_BATCH = 50;
// A pending/processing video older than this never got summarized (its batch
// lifecycle caps at ~95 min — see convex/lib/pollSchedule.ts, and keep this
// threshold above it or a still-polling batch gets re-submitted underneath
// itself). Re-scheduling it can't collide with an in-flight
// batch. Kept > that ceiling with margin.
const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

/**
 * Two safety nets, every 2 hours:
 *  1. Retry videos with summarizeStatus="failed" and attempts < MAX_ATTEMPTS.
 *  2. Sweep videos stuck at "pending"/"processing" for > STALE_AFTER_MS — the
 *     backlog fetchVideos used to drop by only scheduling the first 10 new
 *     videos, plus any batch that died before writing its status.
 *
 * Both are re-scheduled through autoSummarize, which is idempotent: it checks
 * the summary cache first and skips already-summarized videos, so a video can
 * never be double-billed even if it briefly overlaps another batch.
 */
export const run = internalAction({
  handler: async (ctx) => {
    if (skipCron("retry-summarize")) return;

    // Filtered in the queries, before their limits: videos nobody may pay for
    // would otherwise fill every run.
    const channelIds = await ctx.runQuery(internal.creators.getVerifiedChannelIds);

    const failedVideos = await ctx.runQuery(internal.videos.getFailedVideos, {
      maxAttempts: MAX_ATTEMPTS,
      limit: MAX_RETRY_BATCH,
      channelIds,
    });

    const staleVideos = await ctx.runQuery(
      internal.cron.staleVideos.getStalePending,
      {
        maxAttempts: MAX_ATTEMPTS,
        olderThanMs: STALE_AFTER_MS,
        limit: MAX_STALE_BATCH,
        channelIds,
      }
    );

    // Dedupe by videoId (a video is failed OR pending, but be defensive).
    const byId = new Map<string, { videoId: string; title: string }>();
    for (const v of [...failedVideos, ...staleVideos]) {
      if (!byId.has(v.videoId)) {
        byId.set(v.videoId, { videoId: v.videoId, title: v.title });
      }
    }

    if (byId.size === 0) {
      return;
    }

    const titles: Record<string, string> = {};
    for (const { videoId, title } of byId.values()) {
      titles[videoId] = title;
    }

    const chunks = chunkVideoIds([...byId.keys()]);
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const chunkTitles: Record<string, string> = {};
      for (const id of chunk) chunkTitles[id] = titles[id] ?? "";
      await ctx.scheduler.runAfter(
        i * AUTOSUMMARIZE_STAGGER_MS,
        internal.cron.autoSummarize.run,
        { videoIds: chunk, titles: chunkTitles }
      );
    }

    console.log(
      `[retry-summarize] Re-queued ${byId.size} video(s) ` +
        `(${failedVideos.length} failed, ${staleVideos.length} stale) ` +
        `across ${chunks.length} staggered batch(es)`
    );
  },
});
