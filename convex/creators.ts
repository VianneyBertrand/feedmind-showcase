import { ALREADY_FOLLOWING, SEARCH_LIMIT, UNKNOWN_CHANNEL } from "./lib/errors";
import { query, mutation, action, internalQuery, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { requireAuth, getAuthUserId } from "./lib/auth";
import { MAX_BACKUP_READS_PER_USER, readChannelVideos } from "./lib/channelVideos";
import { DEMO_CHANNEL_IDS, DEMO_CREATORS_EN, DEMO_CREATORS_FR, getDemoCreatorSeeds } from "./lib/demoChannels";
import { summaryReadingMinutes } from "./lib/readingTime";
import { extractTakeaway } from "./lib/takeaway";
import { verifiedChannelIds } from "./lib/verifiedChannels";
import { VIDEOS_BEFORE_FOLLOW } from "./feed";
import { followsWithPause } from "./lib/planChannels";
import { creatorLimitFor } from "./lib/tierLimits";
import { channelSearchKey } from "./cache/search";

// List all followed creators for the authenticated user
export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    return followsWithPause(ctx, userId);
  },
});

// Per-channel activity stats for the authenticated user.
// Returns a record keyed by channelId so the management panel can show
// "last video N days ago / X unwatched" without each row issuing its
// own query.
export const stats = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return {} as Record<string, { lastVideoAt: string | null; unviewedCount: number }>;

    const followed = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    if (followed.length === 0) return {};

    // Build set of videoIds the user has already acted on (anything other
    // than `new` counts as "viewed/handled").
    const seenStatuses = await ctx.db
      .query("userFeedStatus")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const handledVideoIds = new Set(
      seenStatuses.filter((s) => s.status !== "new").map((s) => s.videoId)
    );

    const result: Record<string, { lastVideoAt: string | null; unviewedCount: number }> = {};

    for (const creator of followed) {
      // Latest video by publishedAt for this channel (single index hit).
      const latest = await ctx.db
        .query("videos")
        .withIndex("by_channelId_publishedAt", (q) => q.eq("channelId", creator.channelId))
        .order("desc")
        .first();

      // Count unviewed videos for this channel. Cap at 200 most-recent to
      // bound the work even on creators with deep backlog.
      const recent = await ctx.db
        .query("videos")
        .withIndex("by_channelId_publishedAt", (q) => q.eq("channelId", creator.channelId))
        .order("desc")
        .take(200);
      const unviewedCount = recent.filter((v) => !handledVideoIds.has(v.videoId)).length;

      result[creator.channelId] = {
        lastVideoAt: latest?.publishedAt ?? null,
        unviewedCount,
      };
    }

    return result;
  },
});

// The latest summed-up video of each creator suggested to an empty account.
// The channels come from our own list, never from the caller. Only among the
// videos the feed shows after a follow: the one advertised must be there.
export const suggestedVideos = query({
  args: { locale: v.union(v.literal("fr"), v.literal("en")) },
  handler: async (ctx, { locale }) => {
    if (!(await getAuthUserId(ctx))) return [];

    const latest = [];
    for (const { channelId } of getDemoCreatorSeeds(locale)) {
      const videos = await ctx.db
        .query("videos")
        .withIndex("by_channelId_publishedAt", (q) => q.eq("channelId", channelId))
        .order("desc")
        .take(VIDEOS_BEFORE_FOLLOW);
      for (const video of videos) {
        const cached = await ctx.db
          .query("summaryCache")
          .withIndex("by_videoId_depth", (q) => q.eq("videoId", video.videoId).eq("depth", "rapide"))
          .first();
        if (!cached?.summary || !extractTakeaway(cached.summary)) continue;
        latest.push({
          channelId,
          title: video.title,
          readingMinutes: summaryReadingMinutes(cached.summary),
          durationSeconds: video.durationSeconds ?? null,
        });
        break;
      }
    }
    return latest;
  },
});

/**
 * A channel's name and picture as YouTube gave them: our own list, or the
 * stored results of the search it was found with. Never the browser's: the
 * public summary page shows them to everyone.
 */
async function trustedChannel(ctx: QueryCtx, channelId: string, search?: string) {
  const known = [...DEMO_CREATORS_FR, ...DEMO_CREATORS_EN].find((c) => c.channelId === channelId);
  if (known) return { channelName: known.channelName, channelThumbnail: known.channelThumbnail };
  if (!search) return null;

  // Even past its 24 hours: the page may have been open for a while.
  const stored = await ctx.db
    .query("searchCache")
    .withIndex("by_query", (q) => q.eq("query", channelSearchKey(search)))
    .first();
  const results = (stored?.results ?? []) as ChannelResult[];
  const found = results.find((c) => c.channelId === channelId);
  return found ? { channelName: found.channelTitle, channelThumbnail: found.thumbnailUrl } : null;
}

// Follow a creator (with tier enforcement)
export const follow = mutation({
  args: {
    channelId: v.string(),
    /** The words the channel was found with, see `trustedChannel`. */
    search: v.optional(v.string()),
  },
  handler: async (ctx, { channelId, search }) => {
    const userId = await requireAuth(ctx);

    // Check duplicate
    const existing = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId_channelId", (q) =>
        q.eq("userId", userId).eq("channelId", channelId)
      )
      .first();

    if (existing) {
      throw new ConvexError(ALREADY_FOLLOWING);
    }

    // Tier enforcement
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    const tier = profile?.tier ?? "free";
    const limit = creatorLimitFor(tier);

    if (limit !== Infinity) {
      const creators = await ctx.db
        .query("followedCreators")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .collect();

      const customCount = creators.filter((c) => !c.isPopular).length;
      if (customCount >= limit) {
        throw new ConvexError(
          `Creator limit reached. ${tier} tier allows ${limit} creators.`
        );
      }
    }

    const channel = await trustedChannel(ctx, channelId, search);
    if (!channel) throw new ConvexError(UNKNOWN_CHANNEL);

    return ctx.db.insert("followedCreators", {
      userId,
      channelId,
      isPopular: false,
      ...channel,
    });
  },
});

// Unfollow a creator
export const unfollow = mutation({
  args: { id: v.id("followedCreators") },
  handler: async (ctx, { id }) => {
    const userId = await requireAuth(ctx);

    const creator = await ctx.db.get(id);
    if (!creator || creator.userId !== userId) {
      throw new ConvexError("Creator not found.");
    }
    await ctx.db.delete(id);
  },
});

// Get creator info by channelId (public, not user-scoped — for public summary page)
export const getByChannelId = query({
  args: { channelId: v.string() },
  handler: async (ctx, { channelId }) => {
    const creator = await ctx.db
      .query("followedCreators")
      .withIndex("by_channelId", (q) => q.eq("channelId", channelId))
      .first();

    if (!creator) return null;
    return {
      channelName: creator.channelName,
      channelThumbnail: creator.channelThumbnail ?? null,
    };
  },
});

// Get creators for digest: those the plan covers, filtered by digest-included tags
export const getCreatorsForDigest = internalQuery({
  args: {
    userId: v.string(),
    includeUntagged: v.boolean(),
  },
  handler: async (ctx, { userId, includeUntagged }) => {
    const creators = (await followsWithPause(ctx, userId)).filter((c) => !c.paused);

    // Get tags to check digestIncluded
    const tags = await ctx.db
      .query("creatorTags")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const digestIncludedTags = new Set(
      tags.filter((t) => t.digestIncluded).map((t) => t._id as string)
    );

    return creators.filter((c) => {
      if (!c.tagId) return includeUntagged;
      return digestIncludedTags.has(c.tagId as string);
    });
  },
});

// Get all unique channel IDs (for cron RSS fetch).
// Always includes the channels a new account starts with, so its feed is not empty
// even when no signed-in user follows them.
export const getAllChannelIds = internalQuery({
  handler: async (ctx) => {
    const creators = await ctx.db.query("followedCreators").collect();
    const channelIds = new Set(creators.map((c) => c.channelId));
    for (const id of DEMO_CHANNEL_IDS) {
      channelIds.add(id);
    }
    return Array.from(channelIds);
  },
});

// The channels whose new videos may be summarized at our cost.
export const getVerifiedChannelIds = internalQuery({
  handler: async (ctx) => Array.from(await verifiedChannelIds(ctx)),
});

interface ChannelResult {
  channelId: string;
  channelTitle: string;
  description: string;
  thumbnailUrl?: string;
}

// Search YouTube channels (action — external HTTP call)
export const search = action({
  args: {
    query: v.string(),
    maxResults: v.optional(v.number()),
  },
  handler: async (ctx, { query: searchQuery, maxResults }) => {
    const limit = maxResults ?? 10;

    // Derived, never supplied. This used to be a client-controlled `userId`
    // arg, which meant a caller could bill the search against someone else's
    // daily counter — and, since no call site ever passed it, meant the quota
    // below never ran at all. Guests stay unmetered, as before.
    const userId = await getAuthUserId(ctx);

    // Check search cache
    const cached: unknown = await ctx.runQuery(
      internal.cache.search.getInternal,
      { query: channelSearchKey(searchQuery) }
    );
    if (cached) {
      return { channels: cached as ChannelResult[], cached: true };
    }

    // Rate limiting via usage tracking (only for authenticated users)
    const today = new Date().toISOString().split("T")[0];
    if (userId) {
      const profile = await ctx.runQuery(internal.users.getProfileInternal, {
        userId,
      });
      const tier = profile?.tier ?? "free";
      const dailyLimit = tier === "premium" ? 100 : 15;

      const usage = await ctx.runQuery(internal.usageTracking.getCount, {
        userId,
        action: "creator_search",
        date: today,
      });

      if (usage >= dailyLimit) {
        throw new ConvexError(SEARCH_LIMIT);
      }
    }

    // Call YouTube Data API
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) throw new Error("YouTube API key not configured.");

    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=channel&q=${encodeURIComponent(searchQuery)}&maxResults=${limit}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("YouTube API error.");
    const data = await res.json();

    const channels: ChannelResult[] = (data.items ?? []).map(
      (item: { id: { channelId: string }; snippet: { title: string; description: string; thumbnails: { default: { url: string } } } }) => ({
        channelId: item.id.channelId,
        channelTitle: item.snippet.title,
        description: item.snippet.description,
        thumbnailUrl: item.snippet.thumbnails?.default?.url,
      })
    );

    // Cache results
    await ctx.runMutation(internal.cache.search.setInternal, {
      query: channelSearchKey(searchQuery),
      results: channels,
    });

    // Increment usage (only for authenticated users)
    if (userId) {
      await ctx.runMutation(internal.usageTracking.increment, {
        userId,
        action: "creator_search",
        date: today,
      });
    }

    return { channels, cached: false };
  },
});

// First videos of a newly followed channel (only latest 2)
export const fetchNewCreatorVideos = action({
  args: { channelId: v.string() },
  handler: async (ctx, { channelId }) => {
    // Writes into the shared `videos` table, so it must not be anonymous.
    // Every real call site already follows an authenticated `creators.follow`
    // (useCreators) or runs post-signup (onboarding), so this refuses nobody
    // who could legitimately reach it.
    const userId = await requireAuth(ctx);

    try {
      // Limited per account: a loop of calls would use up the allowance that
      // the fetch cron needs during an outage.
      const { videos: latest } = await readChannelVideos(channelId, async () => {
        const allowed = await ctx.runMutation(internal.usageTracking.consume, {
          userId,
          action: "youtube_backup",
          limit: MAX_BACKUP_READS_PER_USER,
        });
        if (!allowed) throw new Error("daily backup limit reached");
      });
      const videos = latest.slice(0, 2);

      if (videos.length > 0) {
        const newVideoIds: string[] = await ctx.runMutation(
          internal.videos.insertBatch,
          { videos }
        );
        // Only for a new video: each lookup uses the YouTube allowance.
        if (newVideoIds.length > 0) {
          await ctx.scheduler.runAfter(0, internal.videos.fillDurations, {});
        }
        return { inserted: newVideoIds.length };
      }
      return { inserted: 0 };
    } catch (err) {
      // Best-effort: the fetch cron reads this channel within 30 min
      // anyway, and notes in `channelChecks` whether that worked.
      console.warn(
        `[creators] First read of ${channelId} failed:`,
        err instanceof Error ? err.message : err
      );
      return { inserted: 0 };
    }
  },
});
