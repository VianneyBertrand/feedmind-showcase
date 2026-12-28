import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { skipCron } from "../lib/cronGuard";

export const run = internalAction({
  handler: async (ctx) => {
    if (skipCron("cleanup-cache")) return;

    // Summaries are deliberately absent: they no longer expire, because they
    // are the only copy of something that was paid for rather than a derivable
    // convenience. See the note in convex/cache/summaries.ts.
    const [transcripts, search, thumbnails] = await Promise.all([
      ctx.runMutation(internal.cache.transcripts.cleanupExpired),
      ctx.runMutation(internal.cache.search.cleanupExpired),
      ctx.runMutation(internal.cache.thumbnailColors.cleanupExpired),
    ]);

    console.log(
      `[cleanup-cache] Deleted: transcripts=${transcripts}, search=${search}, thumbnails=${thumbnails}`
    );
  },
});
