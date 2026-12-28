import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth, getAuthUserId } from "./lib/auth";

// Get feed status for a specific video
export const get = query({
  args: { videoId: v.string() },
  handler: async (ctx, { videoId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    return ctx.db
      .query("userFeedStatus")
      .withIndex("by_userId_videoId", (q) =>
        q.eq("userId", userId).eq("videoId", videoId)
      )
      .first();
  },
});

// Count favorites for the authenticated user.
// Only counts favorites that can actually appear in the feed (video still in
// `videos` AND channel still followed) — otherwise the chip count diverges
// from what the favorites filter displays (e.g. favorites left over from an
// unfollowed creator or a purged video).
export const countFavorites = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return 0;

    const all = await ctx.db
      .query("userFeedStatus")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const favorites = all.filter((s) => s.isFavorite);
    if (favorites.length === 0) return 0;

    const creators = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const followedChannels = new Set(creators.map((c) => c.channelId));

    let count = 0;
    for (const fav of favorites) {
      const video = await ctx.db
        .query("videos")
        .withIndex("by_videoId", (q) => q.eq("videoId", fav.videoId))
        .first();
      if (video && followedChannels.has(video.channelId)) count++;
    }
    return count;
  },
});

// Set feed action (later, ignore, summarize, reset, favorite)
export const setAction = mutation({
  args: {
    videoId: v.string(),
    action: v.union(
      v.literal("later"),
      v.literal("ignore"),
      v.literal("summarize"),
      v.literal("reset"),
      v.literal("favorite")
    ),
  },
  handler: async (ctx, { videoId, action }) => {
    const userId = await requireAuth(ctx);

    const existing = await ctx.db
      .query("userFeedStatus")
      .withIndex("by_userId_videoId", (q) =>
        q.eq("userId", userId).eq("videoId", videoId)
      )
      .first();

    if (action === "favorite") {
      const currentFav = existing?.isFavorite ?? false;
      if (existing) {
        await ctx.db.patch(existing._id, { isFavorite: !currentFav });
      } else {
        await ctx.db.insert("userFeedStatus", {
          userId,
          videoId,
          status: "new",
          isFavorite: true,
        });
      }
      return { videoId, isFavorite: !currentFav };
    }

    const statusMap: Record<string, string> = {
      later: "later",
      ignore: "ignored",
      summarize: "summarized",
      reset: "new",
    };
    const status = statusMap[action] ?? "new";

    if (existing) {
      await ctx.db.patch(existing._id, { status });
    } else {
      await ctx.db.insert("userFeedStatus", {
        userId,
        videoId,
        status,
        isFavorite: false,
      });
    }

    return { videoId, status };
  },
});
