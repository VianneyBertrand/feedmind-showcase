import { action, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { getAuthUserId } from "./lib/auth";
import { enrichVideosForUser } from "./lib/enrichVideos";
import { followsWithPause } from "./lib/planChannels";
import { rankResults } from "./lib/rankResults";
import { embedQuery } from "./lib/voyage";

/**
 * Convex caps a vectorSearch filter at 64 expressions. `q.or(...N eq)` builds
 * N `eq` nodes plus the `or` node itself — if the cap counts the `or` on top
 * of its children (undocumented either way), 64 channels would build 65
 * nodes and could throw at exactly that boundary. Capping at 63 keeps the
 * total at or under 64 under either counting convention, instead of
 * gambling on which one Convex uses right at the edge.
 */
const MAX_FILTER_CHANNELS = 63;
const VECTOR_LIMIT = 30;
const MIN_QUERY_LENGTH = 3;

/**
 * Upper bound on what `hydrate` returns. Without this, an unbounded title
 * match (MIN_QUERY_LENGTH is only 3 chars — "the" matches half a corpus) plus
 * every vector hit flows straight into enrichVideosForUser, which issues one
 * summaryCache read per result. Set to the same order of magnitude as
 * feed.get's page (default pageSize 20, max 50) and equal to VECTOR_LIMIT so
 * the two read as a deliberate pair: the vector path never contributes more
 * candidates than this cap admits anyway.
 */
const MAX_RESULTS = VECTOR_LIMIT;

/**
 * Minimum cosine score for a vector hit to count as a match.
 *
 * vectorSearch always returns its `limit` nearest neighbours, however far
 * away they are — it has no notion of "no match". Without a floor, a query
 * the corpus cannot answer still fills the screen with its 30 least-distant
 * rows, which reads to a user as a broken search rather than an empty one.
 *
 * Measured on this corpus with voyage-4-lite (512 dims), three probe queries:
 *   - off-topic ("recette de risotto aux champignons"): best hit 0.323,
 *     everything below it noise — this is the ceiling a floor must clear
 *   - thematic, no title-word overlap ("comment être plus productif quand on
 *     code"): genuine matches 0.361 – 0.381
 *   - targeted ("Claude Opus 5"): genuine matches 0.32 – 0.481
 *
 * 0.35 sits in the gap between the noise ceiling (0.323) and the thematic
 * floor (0.361). Note the targeted query's range dips *below* it: absolute
 * cosine values are not comparable across queries, so no single number
 * separates them perfectly. This one is deliberately biased toward precision
 * — the exact-term matches it rejects are the ones rankResults' title pass
 * catches anyway, so the two paths cover each other.
 *
 * Re-measure if the embedding model or its dimension count changes; the scale
 * is a property of the model, not of the app.
 */
const MIN_VECTOR_SCORE = 0.35;

/**
 * Semantic feed search.
 *
 * An action, not a query: ctx.vectorSearch only runs in actions, so results
 * are NOT reactive — the client owns the result state.
 *
 * `degraded` is true whenever the vector path didn't run (missing API key)
 * or failed (Voyage down / rejected) — in both cases the response falls back
 * to title-only matching. Without this flag, "Voyage down, no title match"
 * and "genuine no results" are both `{ videos: [] }` and indistinguishable —
 * the same silent-degradation shape already fixed once in embeddings.ts by
 * adding an explicit `error` field.
 */
export const semantic = action({
  args: { query: v.string() },
  handler: async (
    ctx,
    { query },
  ): Promise<{ videos: unknown[]; degraded: boolean; truncated: boolean }> => {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH)
      return { videos: [], degraded: false, truncated: false };

    const channelIds: string[] = await ctx.runQuery(
      internal.search.followedChannelIds,
      {},
    );
    if (channelIds.length === 0) return { videos: [], degraded: false, truncated: false };

    let scores: Array<{ videoId: string; score: number }> = [];
    let vectorVideoIds: string[] = [];
    let degraded = false;

    const apiKey = process.env.VOYAGE_API_KEY;
    if (!apiKey) {
      degraded = true;
      console.warn("[search] VOYAGE_API_KEY not configured, falling back to title-only search.");
    } else {
      try {
        const vector = await embedQuery(trimmed, apiKey);

        // Above 64 channels the index filter would exceed Convex's expression
        // cap, so we skip it and let hydrate post-filter on ownership instead.
        const useFilter = channelIds.length <= MAX_FILTER_CHANNELS;

        const hits = await ctx.vectorSearch("videoEmbeddings", "by_embedding", {
          vector,
          limit: VECTOR_LIMIT,
          ...(useFilter
            ? {
                // Flat q.or(...), not a folded/nested reduce: besides being
                // the idiomatic form, it sidesteps any question of whether
                // Convex's 64-expression cap counts the `or` nodes on top of
                // the `eq` nodes — a nested reduce would add up to 63 more
                // `or` nodes on top of the 64 `eq`s and risk the cap for a
                // reason that has nothing to do with channel count.
                filter: (q) =>
                  q.or(...channelIds.map((id) => q.eq("channelId", id))),
              }
            : {}),
        });

        const rows = await ctx.runQuery(internal.embeddings.listByIds, {
          ids: hits.map((h) => h._id),
        });
        // Keyed by _id, not by array position: listByIds silently drops rows
        // for deleted/missing embeddings, which compacts its output relative
        // to `hits` — pairing by index would misalign every entry after the
        // first gap and pair the wrong videoId with the wrong score.
        const videoIdById = new Map(rows.map((r) => [r._id, r.videoId]));
        scores = hits.flatMap((h) => {
          if (h._score < MIN_VECTOR_SCORE) return [];
          const videoId = videoIdById.get(h._id);
          return videoId ? [{ videoId, score: h._score }] : [];
        });
        vectorVideoIds = scores.map((s) => s.videoId);
      } catch (err) {
        // Voyage down or key rejected: degrade to title-only search rather
        // than failing the whole request.
        degraded = true;
        const msg = err instanceof Error ? err.message : "unknown";
        console.warn(`[search] Vector search unavailable, title-only: ${msg}`);
      }
    }

    const result = await ctx.runQuery(internal.search.hydrate, {
      videoIds: vectorVideoIds,
      scores,
      query: trimmed,
    });

    return { ...result, degraded };
  },
});

/** Channel IDs the caller follows. Empty when unauthenticated. */
export const followedChannelIds = internalQuery({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const creators = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    return creators.map((c) => c.channelId);
  },
});

/**
 * Loads and enriches the candidate videos, then ranks them.
 *
 * Candidates are the vector hits PLUS every followed video whose title matches
 * the query — the title pass runs here because the caller's videos are loaded
 * anyway, so it costs nothing on top.
 *
 * Output is capped at MAX_RESULTS before enrichment: enrichVideosForUser
 * issues one summaryCache read per result, and an uncapped title match (a
 * 3-char query matches broadly) would scale that with the whole followed
 * corpus instead of a bounded page, unlike feed.get.
 *
 * Output shape mirrors feed.get exactly so the client mapper is shared.
 */
export const hydrate = internalQuery({
  args: {
    videoIds: v.array(v.string()),
    scores: v.array(v.object({ videoId: v.string(), score: v.number() })),
    query: v.string(),
  },
  handler: async (ctx, { videoIds, scores, query }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return { videos: [], truncated: false };

    const creators = await followsWithPause(ctx, userId);
    if (creators.length === 0) return { videos: [], truncated: false };

    const channelMap = new Map(
      creators.map((c) => [
        c.channelId,
        { channelName: c.channelName, channelThumbnail: c.channelThumbnail, tagId: c.tagId, paused: c.paused },
      ]),
    );

    // All videos from followed channels — the title pass needs them all, and
    // this is the same access pattern feed.get already uses.
    const candidates = [];
    for (const channelId of channelMap.keys()) {
      const videos = await ctx.db
        .query("videos")
        .withIndex("by_channelId", (q) => q.eq("channelId", channelId))
        .collect();
      candidates.push(...videos);
    }

    const scoreMap = new Map(scores.map((s) => [s.videoId, s.score]));
    const vectorSet = new Set(videoIds);
    const needle = query.trim().toLowerCase();

    const relevant = candidates.filter(
      (video) =>
        vectorSet.has(video.videoId) || video.title.toLowerCase().includes(needle),
    );

    const rankedFull = rankResults(
      relevant.map((v) => ({
        videoId: v.videoId,
        title: v.title,
        publishedAt: v.publishedAt,
        doc: v,
      })),
      scoreMap,
      query,
    );
    // Truthful cap signal: without this, "30 results" reads identically
    // whether that's everything relevant or the first 30 of 200 — the same
    // "caller can't tell truncated from complete" shape the write-count bugs
    // in embeddings.ts already hid once.
    const truncated = rankedFull.length > MAX_RESULTS;
    const ranked = rankedFull.slice(0, MAX_RESULTS);

    // Same enrichment path as feed.get — ranked order is preserved.
    const enriched = await enrichVideosForUser(
      ctx,
      userId,
      ranked.map((entry) => entry.doc),
      channelMap,
    );

    return { videos: enriched, truncated };
  },
});
