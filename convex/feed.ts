import { query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "./lib/auth";
import { enrichVideosForUser, type ChannelInfo } from "./lib/enrichVideos";
import { followsWithPause } from "./lib/planChannels";

/** What a new follower sees of a channel's past: its most recent videos. */
export const VIDEOS_BEFORE_FOLLOW = 2;

// Authenticated feed: combines creators → videos → statuses
export const get = query({
  args: {
    cursor: v.optional(v.string()),
    limit: v.optional(v.number()),
    tagId: v.optional(v.id("creatorTags")),
    favoritesOnly: v.optional(v.boolean()),
    channelId: v.optional(v.string()),
  },
  handler: async (ctx, { cursor, limit, tagId, favoritesOnly, channelId }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { videos: [], nextCursor: null, hasMore: false };

    const pageSize = Math.min(limit ?? 20, 50);

    // Step 1: Get followed creators (optionally filtered by tag)
    let creators = await followsWithPause(ctx, userId);

    if (tagId) {
      creators = creators.filter((c) => c.tagId === tagId);
    }

    if (channelId) {
      creators = creators.filter((c) => c.channelId === channelId);
    }

    if (creators.length === 0) {
      return { videos: [], nextCursor: null, hasMore: false };
    }

    // Build channel → creator map
    const channelMap = new Map<
      string,
      ChannelInfo & { followedAt: number }
    >();
    for (const c of creators) {
      channelMap.set(c.channelId, {
        channelName: c.channelName,
        channelThumbnail: c.channelThumbnail,
        tagId: c.tagId as string | undefined,
        paused: c.paused,
        followedAt: c._creationTime,
      });
    }

    // Step 2: Source videos.
    // favoritesOnly uses a dedicated path: favorites are resolved directly from
    // userFeedStatus (not through the recency window below), otherwise a
    // favorite older than the follow date or beyond the first page silently
    // disappears and the list diverges from countFavorites.
    const filteredVideos: Array<{
      _id: import("./_generated/dataModel").Id<"videos">;
      _creationTime: number;
      channelId: string;
      videoId: string;
      title: string;
      publishedAt?: string;
      thumbnailUrl?: string;
      type?: string;
      durationSeconds?: number;
      summarizeStatus?: string;
      summarizeError?: string;
      summarizeAttempts?: number;
    }> = [];

    if (favoritesOnly) {
      const favStatuses = await ctx.db
        .query("userFeedStatus")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .collect();
      for (const s of favStatuses) {
        if (!s.isFavorite) continue;
        const video = await ctx.db
          .query("videos")
          .withIndex("by_videoId", (q) => q.eq("videoId", s.videoId))
          .first();
        if (video && channelMap.has(video.channelId)) {
          filteredVideos.push(video);
        }
      }
    } else {
      const channelIds = Array.from(channelMap.keys());
      const allVideos: typeof filteredVideos = [];
      for (const chId of channelIds) {
        const videos = await ctx.db
          .query("videos")
          .withIndex("by_channelId_publishedAt", (q) =>
            q.eq("channelId", chId)
          )
          .collect();
        allVideos.push(...videos);
      }

      // For each channel, keep videos published AFTER follow + always keep the 2 most recent
      const videosByChannel = new Map<string, typeof allVideos>();
      for (const video of allVideos) {
        const list = videosByChannel.get(video.channelId) ?? [];
        list.push(video);
        videosByChannel.set(video.channelId, list);
      }

      for (const [chId, videos] of videosByChannel) {
        const creatorInfo = channelMap.get(chId);
        if (!creatorInfo) continue;

        // Sort by publishedAt descending
        videos.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));

        // Always include the 2 most recent videos (for onboarding/initial follow)
        const top2 = new Set(videos.slice(0, VIDEOS_BEFORE_FOLLOW).map((v) => v.videoId));

        for (const video of videos) {
          if (top2.has(video.videoId)) {
            filteredVideos.push(video);
          } else if (!video.publishedAt) {
            filteredVideos.push(video);
          } else if (new Date(video.publishedAt).getTime() >= creatorInfo.followedAt) {
            filteredVideos.push(video);
          }
        }
      }
    }

    // Sort by publishedAt descending
    filteredVideos.sort((a, b) => {
      const dateA = a.publishedAt ?? "";
      const dateB = b.publishedAt ?? "";
      return dateB.localeCompare(dateA);
    });

    // Apply cursor
    let cursorFiltered = filteredVideos;
    if (cursor) {
      cursorFiltered = filteredVideos.filter(
        (v) => (v.publishedAt ?? "") < cursor
      );
    }

    // Step 3: enrich the page (shared with search.hydrate)
    const page = cursorFiltered.slice(0, pageSize + 1);
    const enriched = await enrichVideosForUser(ctx, userId, page, channelMap);

    const hasMore = enriched.length > pageSize;
    const results = hasMore ? enriched.slice(0, pageSize) : enriched;
    const nextCursor =
      hasMore && results.length > 0
        ? results[results.length - 1].publishedAt ?? null
        : null;

    return { videos: results, nextCursor, hasMore };
  },
});
