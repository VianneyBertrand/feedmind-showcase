import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { extractTakeaway } from "./takeaway";
import { summaryReadingMinutes } from "./readingTime";
import { deriveSummaryState } from "./summaryState";

export type ChannelInfo = {
  channelName: string;
  channelThumbnail?: string;
  tagId?: string;
  /** The account's plan no longer covers it, see `planChannels.ts`. */
  paused?: boolean;
};

/**
 * Turns raw video docs into the shape the feed tile consumes.
 *
 * Shared by feed.get and search.hydrate: the tile renders from one enrichment
 * path, so the two screens cannot drift apart. Callers own selection,
 * ordering and pagination; this only enriches what it is handed, preserving
 * the input order.
 */
export async function enrichVideosForUser(
  ctx: QueryCtx,
  userId: string,
  videos: Doc<"videos">[],
  channelMap: Map<string, ChannelInfo>,
) {
  const idSet = new Set(videos.map((v) => v.videoId));

  const statuses = await ctx.db
    .query("userFeedStatus")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();
  const statusMap = new Map(
    statuses.filter((s) => idSet.has(s.videoId)).map((s) => [s.videoId, s]),
  );

  const allTags = await ctx.db
    .query("creatorTags")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();
  const tagNameMap = new Map(allTags.map((t) => [t._id as string, t.name]));

  const enriched = [];
  for (const video of videos) {
    const creatorInfo = channelMap.get(video.channelId);
    const status = statusMap.get(video.videoId);

    const cached = await ctx.db
      .query("summaryCache")
      .withIndex("by_videoId_depth", (q) =>
        q.eq("videoId", video.videoId).eq("depth", "rapide"),
      )
      .first();
    const takeaway = cached?.summary ? extractTakeaway(cached.summary) || null : null;

    enriched.push({
      _id: video._id,
      videoId: video.videoId,
      title: video.title,
      channelId: video.channelId,
      channelName: creatorInfo?.channelName ?? "",
      channelThumbnail: creatorInfo?.channelThumbnail,
      publishedAt: video.publishedAt,
      thumbnailUrl: video.thumbnailUrl,
      type: video.type,
      durationSeconds: video.durationSeconds,
      status: status?.status ?? "new",
      isFavorite: status?.isFavorite ?? false,
      tagName: creatorInfo?.tagId ? tagNameMap.get(creatorInfo.tagId) ?? null : null,
      takeaway,
      readingMinutes: cached?.summary ? summaryReadingMinutes(cached.summary) : null,
      summaryState: deriveSummaryState(
        video.summarizeStatus,
        video.summarizeAttempts,
        !!takeaway,
        { creatorPaused: creatorInfo?.paused, ageMs: Date.now() - video._creationTime },
      ),
    });
  }

  return enriched;
}
