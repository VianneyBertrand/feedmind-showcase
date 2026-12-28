import { internalQuery } from "../_generated/server";
import { v } from "convex/values";
import { AUTO_SUMMARY_MAX_AGE_MS } from "../lib/summaryState";

/**
 * Videos stuck without ever getting summarized: still "pending" (never
 * scheduled) or "processing" (batch died mid-flight), older than `olderThanMs`
 * and with `summarizeAttempts < maxAttempts`.
 *
 * The age gate guarantees a video's normal batch lifecycle (submit -> poll ->
 * resolve, capped at ~91 min) has already ended, so the safety net never
 * double-submits an in-flight video. The attempts gate excludes the frozen
 * legacy backlog (`summarizeAttempts = 99`, and anyway status "failed").
 *
 * `channelIds`: the channels we may pay for, see `lib/verifiedChannels.ts`.
 *
 * Defined in a default-runtime module (not the "use node" retrySummarize
 * action) so it can query the DB.
 */
export const getStalePending = internalQuery({
  args: {
    maxAttempts: v.number(),
    olderThanMs: v.number(),
    limit: v.number(),
    channelIds: v.array(v.string()),
  },
  handler: async (ctx, { maxAttempts, olderThanMs, limit, channelIds }) => {
    const cutoff = Date.now() - olderThanMs;

    // One channel at a time: reading every waiting video would also read those
    // of unchecked accounts, which wait for as long as nobody confirms.
    const waiting = await Promise.all(
      channelIds.flatMap((channelId) =>
        ["pending", "processing"].map((status) =>
          ctx.db
            .query("videos")
            .withIndex("by_channelId_summarizeStatus", (q) =>
              q.eq("channelId", channelId).eq("summarizeStatus", status)
            )
            .collect()
        )
      )
    );

    return waiting
      .flat()
      .filter((video) => (video.summarizeAttempts ?? 0) < maxAttempts)
      .filter((video) => video._creationTime < cutoff)
      .filter((video) => video._creationTime >= Date.now() - AUTO_SUMMARY_MAX_AGE_MS)
      .sort((a, b) => a._creationTime - b._creationTime)
      .slice(0, limit);
  },
});
