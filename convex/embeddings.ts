import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { buildEmbeddableText } from "./lib/embeddableText";
import { embedDocuments } from "./lib/voyage";

/**
 * Insert or replace the embedding for one video.
 *
 * A video is embedded twice over its life: once on title alone at RSS insert
 * time, then again with the full summary once the batch resolves. The second
 * write must overwrite the first, never append.
 */
export const upsert = internalMutation({
  args: {
    videoId: v.string(),
    channelId: v.string(),
    embedding: v.array(v.float64()),
    source: v.string(),
  },
  handler: async (ctx, { videoId, channelId, embedding, source }) => {
    const existing = await ctx.db
      .query("videoEmbeddings")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();

    const doc = { videoId, channelId, embedding, source, embeddedAt: Date.now() };

    if (existing) {
      await ctx.db.patch(existing._id, doc);
    } else {
      await ctx.db.insert("videoEmbeddings", doc);
    }
  },
});

/**
 * Resolve vectorSearch _ids back to videoIds (vectorSearch returns ids only).
 *
 * Returns `_id` alongside `videoId` so the caller can key its score map by
 * `_id` instead of by array position: missing docs are simply skipped here,
 * which compacts the output relative to `ids` — any positional pairing
 * (`rows[i]` <-> `hits[i]`) silently misaligns every row after the first gap.
 */
export const listByIds = internalQuery({
  args: { ids: v.array(v.id("videoEmbeddings")) },
  handler: async (ctx, { ids }) => {
    const rows = [];
    for (const id of ids) {
      const doc = await ctx.db.get(id);
      if (doc) rows.push({ _id: doc._id, videoId: doc.videoId });
    }
    return rows;
  },
});

/**
 * Rows read per page by `listUnindexed` / `listStale`, and the ceiling on any
 * caller-supplied `pageSize`.
 *
 * Both queries used to `.collect()` a whole table and paid for it on
 * 2026-07-26: dev crashed in `backfill` with "Too many bytes read in a single
 * function execution" (16 MB limit). Each query execution now reads one page,
 * so its cost no longer grows with the table. Worst case per execution:
 * - `listUnindexed`: 100 videos (~1 KB) + up to 100 embedding rows read by
 *   `.first()` (512 float64 = 4 KB, ~4.5 KB with fields) ≈ 0.55 MB.
 * - `listStale`: 100 embedding rows (~4.5 KB) + up to 100 `summaryCache` rows
 *   (JSON summary, a few KB to a few tens of KB) ≈ 3-5 MB.
 * Either stays far under 16 MB; a summary row would have to average ~150 KB
 * to reach it.
 */
export const BACKFILL_PAGE_SIZE = 100;

/**
 * Most pages one `backfill` call walks per phase (50 × 100 = 5,000 rows).
 * Each page is its own `runQuery` transaction, so the per-query limit is not
 * what this protects; it caps the action's total work so a single call cannot
 * walk an arbitrarily large table. Hitting it is NOT "nothing to do":
 * `backfill` then returns `done: false` and a `cursor` to resume from.
 */
export const BACKFILL_MAX_PAGES = 50;

function clampPageSize(pageSize: number): number {
  if (!Number.isFinite(pageSize)) return BACKFILL_PAGE_SIZE;
  return Math.min(BACKFILL_PAGE_SIZE, Math.max(1, Math.floor(pageSize)));
}

/**
 * Videos with no embedding row yet, within ONE page of the `videos` table —
 * drives phase 1 of the backfill action.
 *
 * Paginated rather than `.collect()`ed (see `BACKFILL_PAGE_SIZE`). An empty
 * `unindexed` with `isDone: false` means "nothing in this page", not "nothing
 * left": the caller must follow `continueCursor`. `pageSize` is clamped to
 * `BACKFILL_PAGE_SIZE`, so no caller can reintroduce the unbounded read.
 */
export const listUnindexed = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), pageSize: v.number() },
  handler: async (ctx, { cursor, pageSize }) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("videos")
      .paginate({ cursor, numItems: clampPageSize(pageSize) });

    const unindexed: Array<{ videoId: string; channelId: string; title: string }> = [];
    for (const video of page) {
      const existing = await ctx.db
        .query("videoEmbeddings")
        .withIndex("by_videoId", (q) => q.eq("videoId", video.videoId))
        .first();
      if (!existing) {
        unindexed.push({
          videoId: video.videoId,
          channelId: video.channelId,
          title: video.title,
        });
      }
    }
    return { unindexed, continueCursor, isDone };
  },
});

/**
 * Embeddings stuck at `source: "title"` that a re-embed can actually upgrade
 * right now — i.e. a *live* (non-expired) cached summary already exists for
 * them.
 *
 * Live scenario this recovers: RSS insert writes a title-only vector
 * (`cron/fetchVideos.ts`); `cron/pollSummarizeBatch.ts` later
 * fires-and-forgets a re-embed via
 * `ctx.scheduler.runAfter(0, internal.embeddings.indexVideos, ...)` once the
 * summary batch resolves; if Voyage 429s at that moment, `indexVideos`
 * reports `{ written: 0, error }` but the scheduler call has nowhere to send
 * that return value — it's simply discarded. Without this query, such a row
 * is invisible: `listUnindexed` only finds videos with NO row at all, and
 * this one already has one. Drives the second phase of `backfill`.
 *
 * The live-cache filter is not optional polish — it's the fix for a real
 * incident. Every brand-new video is `source: "title"` for a while by
 * design (`cron/fetchVideos.ts` writes it before the summary exists), and
 * that is the OVERWHELMING majority of title rows at any given moment, not
 * an anomaly. Without this filter, `listStale` returned every one of them,
 * `backfill` phase 2 re-embedded the identical title text each round (same
 * `achievedSource: "title"` result, a wasted Voyage call), and reported
 * `{ indexed: N }` — progress that never actually happened. The documented
 * drain loop ("run until indexed === 0") never terminated. Filtering to rows
 * with a live cached summary means every row this query returns can
 * genuinely upgrade to `source: "summary"`, so `indexVideos`' real write
 * count *is* the upgrade count — no separate bookkeeping needed downstream.
 *
 * Like `listUnindexed`, this reads ONE page of title rows per execution (each
 * row carries a 512-float vector; `.collect()`ing them all is what blows the
 * per-query byte limit). An empty `stale` with `isDone: false` means "nothing
 * upgradable in this page" — follow `continueCursor`.
 */
export const listStale = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), pageSize: v.number() },
  handler: async (ctx, { cursor, pageSize }) => {
    const { page, continueCursor, isDone } = await ctx.db
      .query("videoEmbeddings")
      .withIndex("by_source", (q) => q.eq("source", "title"))
      .paginate({ cursor, numItems: clampPageSize(pageSize) });

    const stale: Array<{ videoId: string; channelId: string }> = [];
    for (const row of page) {
      const summary = await ctx.db
        .query("summaryCache")
        .withIndex("by_videoId_depth", (q) =>
          q.eq("videoId", row.videoId).eq("depth", "rapide"),
        )
        .first();
      if (summary) {
        stale.push({ videoId: row.videoId, channelId: row.channelId });
      }
    }
    return { stale, continueCursor, isDone };
  },
});

/** Video plus its creator name — the two inputs to buildEmbeddableText. */
export const getVideoForIndexing = internalQuery({
  args: { videoId: v.string() },
  handler: async (ctx, { videoId }) => {
    const video = await ctx.db
      .query("videos")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();
    if (!video) return null;

    const creator = await ctx.db
      .query("followedCreators")
      .withIndex("by_channelId", (q) => q.eq("channelId", video.channelId))
      .first();

    return {
      videoId: video.videoId,
      channelId: video.channelId,
      title: video.title,
      channelName: creator?.channelName ?? "",
    };
  },
});

/**
 * Embeds a batch of videos and stores the vectors.
 *
 * source "title": no summary yet, the vector is built on the title alone —
 * the video stays findable, just less finely. source "summary": the cached
 * summary exists, so the vector covers the actual content.
 */
export const indexVideos = internalAction({
  args: {
    videoIds: v.array(v.string()),
    source: v.string(),
  },
  handler: async (
    ctx,
    { videoIds, source },
  ): Promise<{ written: number; error?: string }> => {
    const apiKey = process.env.VOYAGE_API_KEY;
    if (!apiKey) {
      console.warn("[embeddings] VOYAGE_API_KEY not configured, skipping.");
      return { written: 0 };
    }
    if (videoIds.length === 0) return { written: 0 };

    const targets: Array<{
      videoId: string;
      channelId: string;
      text: string;
      // Achieved, not requested: `source === "summary"` only means a cache
      // read was attempted. The cache can miss (never generated) or be past
      // its 30-day TTL (convex/cache/summaries.ts returns null on expiry),
      // in which case buildEmbeddableText silently falls back to
      // title+channel — the row must record "title" in that case, or
      // listStale (and the backfill phase built on it) can never find it.
      achievedSource: string;
    }> = [];

    for (const videoId of videoIds) {
      const video = await ctx.runQuery(internal.embeddings.getVideoForIndexing, {
        videoId,
      });
      if (!video) continue;

      let summaryJson: string | undefined;
      if (source === "summary") {
        const cached = await ctx.runQuery(
          internal.cache.summaries.getByVideoIdInternal,
          { videoId, depth: "rapide" },
        );
        summaryJson = cached?.summary;
      }

      const text = buildEmbeddableText({
        title: video.title,
        channelName: video.channelName,
        summaryJson,
      });
      if (text) {
        targets.push({
          videoId,
          channelId: video.channelId,
          text,
          achievedSource: summaryJson ? "summary" : "title",
        });
      }
    }

    if (targets.length === 0) return { written: 0 };

    // Hoisted above the try: if a runMutation upsert throws mid-loop (after
    // some rows were already persisted), the catch below must still report
    // the real partial count instead of resetting to 0 — under-reporting a
    // partial success is a lesser sin than the original bug, but the "real
    // count on every path" requirement means it has to be accurate here too.
    let written = 0;
    let writtenAsSummary = 0;

    try {
      const vectors = await embedDocuments(targets.map((t) => t.text), apiKey);
      for (let i = 0; i < targets.length; i++) {
        if (!vectors[i]) continue;
        await ctx.runMutation(internal.embeddings.upsert, {
          videoId: targets[i].videoId,
          channelId: targets[i].channelId,
          embedding: vectors[i],
          source: targets[i].achievedSource,
        });
        written++;
        if (targets[i].achievedSource === "summary") writtenAsSummary++;
      }
      // Logged from achievedSource, not the requested `source` arg: a
      // "summary" request with cache misses can silently resolve to
      // title-only writes, and the log should say what actually happened.
      console.log(
        `[embeddings] Indexed ${written} video(s), requested=${source}, achieved summary=${writtenAsSummary}/title=${written - writtenAsSummary}`,
      );
      return { written };
    } catch (err) {
      // Non-fatal for the SUMMARIZE pipeline: an unindexed video is still
      // findable by title, and the backfill picks it up later. But the
      // failure must stay visible to a caller that wants to know — `written`
      // reflects whatever was actually persisted before the throw (0 if the
      // Voyage call itself failed, before any upsert ran; > 0 if it failed
      // partway through the upsert loop), and `error` is always set on this
      // path, which distinguishes any failure from the legitimate no-op case
      // above (`{ written: 0 }` with no `error`, e.g. no targets to embed).
      const msg = err instanceof Error ? err.message : "unknown";
      console.warn(`[embeddings] Indexing failed: ${msg}`);
      return { written, error: msg };
    }
  },
});

type BackfillPhase = "unindexed" | "stale";
type BackfillCursor = { phase: BackfillPhase; cursor: string | null };

function encodeBackfillCursor(c: BackfillCursor): string {
  return JSON.stringify(c);
}

function decodeBackfillCursor(raw: string | undefined): BackfillCursor {
  if (raw === undefined) return { phase: "unindexed", cursor: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("[embeddings] backfill: malformed cursor (not JSON).");
  }
  const p = parsed as Partial<BackfillCursor> | null;
  if (
    !p ||
    (p.phase !== "unindexed" && p.phase !== "stale") ||
    !(p.cursor === null || typeof p.cursor === "string")
  ) {
    throw new Error("[embeddings] backfill: malformed cursor.");
  }
  return { phase: p.phase, cursor: p.cursor };
}

/**
 * Walk full pages from `start` until at least `limit` items are collected,
 * the end is reached, or `maxPages` pages were read. `next` is where the
 * following walk must start; it is always a cursor *after* every row read
 * here, which is why every item found is returned, even past `limit`: a
 * cursor can only point at a page boundary, so dropping the surplus of the
 * last page would skip those rows until the next drain. The surplus is under
 * one page.
 */
async function walkPages<T>(
  fetchPage: (
    cursor: string | null,
    pageSize: number,
  ) => Promise<{ items: T[]; continueCursor: string; isDone: boolean }>,
  start: string | null,
  limit: number,
  pageSize: number,
  maxPages: number,
): Promise<{ items: T[]; next: string | null; reachedEnd: boolean }> {
  const items: T[] = [];
  let cursor = start;
  for (let pages = 0; pages < maxPages; pages++) {
    const page = await fetchPage(cursor, pageSize);
    items.push(...page.items);
    cursor = page.continueCursor;
    if (page.isDone) return { items, next: cursor, reachedEnd: true };
    if (items.length >= limit) return { items, next: cursor, reachedEnd: false };
  }
  // Page cap reached before `limit` or the end: NOT "nothing left".
  return { items, next: cursor, reachedEnd: false };
}

type BackfillResult = {
  indexed: number;
  error?: string;
  done: boolean;
  cursor?: string;
};

/**
 * Backfill: index every video that has no embedding row yet, then — once
 * that's drained — re-attempt rows stuck at `source: "title"` that a
 * cached summary can actually upgrade right now (see `listStale`). Two
 * phases so a caller running the drain loop also sweeps up stale rows
 * without a second, separately-remembered command.
 *
 * `indexed` counts real writes, and phase 2 only ever sees candidates that
 * `listStale` has already confirmed have a cached summary — so a successful
 * phase-2 write is always a genuine title→summary upgrade, never a same-text
 * re-write. A title-only row with no summary yet (the normal, expected state
 * for a freshly-fetched video) is never a candidate in the first place, so it
 * can't be attempted, written, and counted as progress round after round.
 *
 * Return value is deliberately NOT just `{ indexed: number }`: a caller
 * driving a drain loop needs to be able to tell "0 because there was nothing
 * left to do in EITHER phase" apart from "0 because every round is failing
 * (e.g. a persistent 429)" — those look identical as a bare count and
 * conflating them is exactly the shape of the original bug, one level up.
 * `error` is only ever set when a round actually failed, in whichever phase
 * ran.
 *
 * Paging. Each phase walks its table one bounded page per `runQuery` (see
 * `BACKFILL_PAGE_SIZE`), collecting candidates until it has `limit` of them
 * or reaches the end, and walks at most `BACKFILL_MAX_PAGES` pages per call.
 * Pages are always full-size, whatever `limit` is: sizing them on `limit`
 * made a small `limit` crawl (limit 2 read 2 rows per query, 100 rows per
 * call, and needed dozens of calls to reach the first unindexed video of a
 * mostly-indexed table). `limit` is therefore a target, not a ceiling: the
 * walk stops at the first page boundary where it is met, and a call may index
 * up to one page (`BACKFILL_PAGE_SIZE` - 1) more. `embedDocuments` chunks its
 * own Voyage requests, so the surplus cannot exceed a request cap. The walk
 * always resumes exactly after the last row it read. That
 * gives `indexed === 0` a third meaning besides "done" and "failing": "this
 * call ran out of pages before finding anything". Hence two more fields:
 * - `done`: true only when phase 2 walked to the end of its table and found
 *   nothing. It is the ONLY "nothing left to do" signal.
 * - `cursor`: opaque; pass it back as `cursor` to resume where this call
 *   stopped. Absent when `done`. On `error` it is the cursor this call
 *   started from, so the next call retries the same candidates.
 *
 * Drain loop: start with no cursor, then repeat with the returned `cursor`
 * until `done` (stop on `error`). Each call either finishes, fails, or moves
 * the cursor forward, so a drain over an unchanged corpus terminates. A
 * caller that ignores `cursor` still works — every call restarts from the
 * top, like before — but must not read `indexed === 0` alone as "finished":
 * on a table larger than one call's page budget that can be a capped walk.
 * Videos inserted behind the cursor during a drain are picked up by the next
 * drain, which starts from the top.
 */
export const backfill = internalAction({
  args: {
    limit: v.number(),
    cursor: v.optional(v.string()),
    // Injectable for tests; both are clamped to the production constants, so
    // a caller can make pages smaller or the walk shorter, never larger.
    pageSize: v.optional(v.number()),
    maxPages: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<BackfillResult> => {
    const limit = Math.floor(args.limit);
    if (!Number.isFinite(limit) || limit < 1) {
      throw new Error("[embeddings] backfill: limit must be >= 1.");
    }
    const pageSize = clampPageSize(args.pageSize ?? BACKFILL_PAGE_SIZE);
    const maxPages =
      args.maxPages === undefined || !Number.isFinite(args.maxPages)
        ? BACKFILL_MAX_PAGES
        : Math.min(BACKFILL_MAX_PAGES, Math.max(1, Math.floor(args.maxPages)));
    const start = decodeBackfillCursor(args.cursor);

    // Shared by both phases: index the candidates, report real writes, and
    // decide where the next call resumes.
    const indexAndReport = async (
      phase: BackfillPhase,
      videoIds: string[],
      startCursor: string | null,
      next: string | null,
    ): Promise<BackfillResult> => {
      const result = await ctx.runAction(internal.embeddings.indexVideos, {
        videoIds,
        source: "summary",
      });
      if (result.error) {
        console.warn(
          `[embeddings] Backfill round (${phase === "unindexed" ? "never-indexed" : "stale title-only"}) failed: ${result.error}`,
        );
        // Retry the same candidates next call: do not move past rows whose
        // write failed.
        return {
          indexed: result.written,
          error: result.error,
          done: false,
          cursor: encodeBackfillCursor({ phase, cursor: startCursor }),
        };
      }
      // Report the real number of rows written, not the candidate count —
      // returning the candidate count unconditionally is what hid a total
      // indexing failure behind a false "success" for 20+ rounds.
      return {
        indexed: result.written,
        done: false,
        cursor: encodeBackfillCursor({ phase, cursor: next }),
      };
    };

    if (start.phase === "unindexed") {
      const walk = await walkPages(
        async (cursor, numItems) => {
          const r = await ctx.runQuery(internal.embeddings.listUnindexed, {
            cursor,
            pageSize: numItems,
          });
          return { items: r.unindexed, continueCursor: r.continueCursor, isDone: r.isDone };
        },
        start.cursor,
        limit,
        pageSize,
        maxPages,
      );
      if (walk.items.length > 0) {
        return indexAndReport(
          "unindexed",
          walk.items.map((p) => p.videoId),
          start.cursor,
          walk.next,
        );
      }
      if (!walk.reachedEnd) {
        console.log(
          "[embeddings] Backfill: page cap reached with nothing to index yet; resume from cursor.",
        );
        return {
          indexed: 0,
          done: false,
          cursor: encodeBackfillCursor({ phase: "unindexed", cursor: walk.next }),
        };
      }
      // Phase 1 walked to the end and found nothing: fall through to phase 2
      // from the top of its own table.
    }

    // Phase 2: nothing left with zero embeddings. Check for rows stuck at
    // source "title" that a cached summary can now upgrade — e.g. a
    // poller-time Voyage 429 whose failure the fire-and-forget scheduler
    // call in cron/pollSummarizeBatch.ts had no way to report (see
    // listStale's doc comment). Without this phase those rows are
    // permanently un-searchable by topic and undetectable, since
    // listUnindexed only sees videos with NO row at all.
    //
    // Candidates are already filtered to rows with a cached summary — the
    // ordinary "video fetched, not summarized yet" title row is not stale,
    // just new, and is never selected.
    const staleStart = start.phase === "stale" ? start.cursor : null;
    const walk = await walkPages(
      async (cursor, numItems) => {
        const r = await ctx.runQuery(internal.embeddings.listStale, {
          cursor,
          pageSize: numItems,
        });
        return { items: r.stale, continueCursor: r.continueCursor, isDone: r.isDone };
      },
      staleStart,
      limit,
      pageSize,
      maxPages,
    );
    if (walk.items.length > 0) {
      return indexAndReport(
        "stale",
        walk.items.map((s) => s.videoId),
        staleStart,
        walk.next,
      );
    }
    if (!walk.reachedEnd) {
      console.log(
        "[embeddings] Backfill: page cap reached with nothing to upgrade yet; resume from cursor.",
      );
      return {
        indexed: 0,
        done: false,
        cursor: encodeBackfillCursor({ phase: "stale", cursor: walk.next }),
      };
    }

    // Both phases walked to the end and found nothing: this, and only this,
    // is "nothing to do".
    console.log("[embeddings] Backfill: nothing to do.");
    return { indexed: 0, done: true };
  },
});
