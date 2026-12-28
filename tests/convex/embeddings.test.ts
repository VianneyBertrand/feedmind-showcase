import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { BACKFILL_PAGE_SIZE } from "../../convex/embeddings";

const modules = import.meta.glob("../../convex/**/*.ts");

/**
 * These cover the REPORTING path — indexVideos / backfill's return value
 * being truthful about what was actually written — not the chunking math
 * (that's tests/unit/voyage.test.ts). This is the path that hid the
 * original incident for 20+ rounds: a failed round reported success, and a
 * candidate count was reported instead of an actual-writes count.
 *
 * Mocked at the convex/lib/voyage module boundary (no network call): the
 * action under test doesn't care how embedDocuments produces vectors or
 * throws, only that indexVideos/backfill report the outcome honestly.
 */
vi.mock("../../convex/lib/voyage", async () => {
  const actual = await vi.importActual<typeof import("../../convex/lib/voyage")>(
    "../../convex/lib/voyage",
  );
  return { ...actual, embedDocuments: vi.fn() };
});

import { embedDocuments } from "../../convex/lib/voyage";

async function seedVideo(t: ReturnType<typeof convexTest>, videoId: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("videos", {
      videoId,
      channelId: "ch-1",
      title: `Title for ${videoId}`,
    });
  });
}

beforeAll(() => {
  process.env.VOYAGE_API_KEY = "test-key";
});

afterEach(() => {
  vi.mocked(embedDocuments).mockReset();
});

describe("indexVideos — reporting", () => {
  it("reports zero written and surfaces the error when embedding fails", async () => {
    vi.mocked(embedDocuments).mockRejectedValue(
      new Error("Voyage API error 429: rate limited"),
    );
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");

    const result = await t.action(internal.embeddings.indexVideos, {
      videoIds: ["v1"],
      source: "title",
    });

    expect(result.written).toBe(0);
    expect(result.error).toMatch(/429/);

    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows).toHaveLength(0);
  });

  it("reports the true number of upserts on success, with no error", async () => {
    vi.mocked(embedDocuments).mockResolvedValue([
      [0.1, 0.2],
      [0.3, 0.4],
    ]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await seedVideo(t, "v2");

    const result = await t.action(internal.embeddings.indexVideos, {
      videoIds: ["v1", "v2"],
      source: "title",
    });

    expect(result.written).toBe(2);
    expect(result.error).toBeUndefined();

    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows).toHaveLength(2);
  });
});

describe("indexVideos — achieved source (finding: recorded source must match what was actually embedded)", () => {
  it("stores achieved source 'title' when a summary cache miss forces a fallback, even though 'summary' was requested", async () => {
    vi.mocked(embedDocuments).mockResolvedValue([[0.1, 0.2]]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1"); // no summaryCache entry at all

    const result = await t.action(internal.embeddings.indexVideos, {
      videoIds: ["v1"],
      source: "summary",
    });

    expect(result.written).toBe(1);
    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe("title");
  });

  it("embeds from a summary stored long ago — summaries have no TTL to fall past", async () => {
    // This used to assert the opposite: a summary older than 30 days was read
    // as absent and the video fell back to title-only embedding. Summaries no
    // longer expire (see convex/cache/summaries.ts), so age is not a reason to
    // ignore one. Reintroduce a TTL and this test is what fails.
    vi.mocked(embedDocuments).mockResolvedValue([[0.1, 0.2]]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      await ctx.db.insert("summaryCache", {
        videoId: "v1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "written a year ago" }),
        cachedAt: Date.now() - 365 * 24 * 60 * 60 * 1000,
      });
    });

    const result = await t.action(internal.embeddings.indexVideos, {
      videoIds: ["v1"],
      source: "summary",
    });

    expect(result.written).toBe(1);
    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows[0].source).toBe("summary");
  });

  it("stores achieved source 'summary' when the cache genuinely hits", async () => {
    vi.mocked(embedDocuments).mockResolvedValue([[0.1, 0.2]]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      await ctx.db.insert("summaryCache", {
        videoId: "v1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "fresh" }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 100_000,
      });
    });

    const result = await t.action(internal.embeddings.indexVideos, {
      videoIds: ["v1"],
      source: "summary",
    });

    expect(result.written).toBe(1);
    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows[0].source).toBe("summary");
  });
});

describe("listStale + backfill phase 2 (finding: title-only rows had no recovery path)", () => {
  it("listStale returns a title-only row only when a live cached summary exists for it", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      // v-title: stuck at "title" AND upgradable — the one case this query
      // should surface.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v-title",
        channelId: "ch-1",
        embedding: [0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
      await ctx.db.insert("summaryCache", {
        videoId: "v-title",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "now available" }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 100_000,
      });
      // v-summary: already upgraded, not a "title" row at all.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v-summary",
        channelId: "ch-1",
        embedding: [0.1],
        source: "summary",
        embeddedAt: Date.now(),
      });
    });

    const { stale } = await t.query(internal.embeddings.listStale, { cursor: null, pageSize: 10 });
    expect(stale.map((s) => s.videoId)).toEqual(["v-title"]);
  });

  it("listStale excludes a title-only row with no cached summary at all — the common, expected case for a fresh video (finding: this is the row that spun forever)", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v-fresh",
        channelId: "ch-1",
        embedding: [0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
    });

    const { stale } = await t.query(internal.embeddings.listStale, { cursor: null, pageSize: 10 });
    expect(stale).toHaveLength(0);
  });

  it("listStale still surfaces a title-only row whose stored summary is old — age is not absence", async () => {
    // The inverse of this used to hold: a summary past 30 days was skipped,
    // because it was about to be deleted. Nothing deletes summaries now, so an
    // old one is just as upgradable as a fresh one.
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v-old",
        channelId: "ch-1",
        embedding: [0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
      await ctx.db.insert("summaryCache", {
        videoId: "v-old",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "written a year ago" }),
        cachedAt: Date.now() - 365 * 24 * 60 * 60 * 1000,
      });
    });

    const { stale } = await t.query(internal.embeddings.listStale, { cursor: null, pageSize: 10 });
    expect(stale.map((s) => s.videoId)).toEqual(["v-old"]);
  });

  it("backfill re-attempts stale title-only rows once listUnindexed is drained, and upgrades the source on success", async () => {
    vi.mocked(embedDocuments).mockResolvedValue([[0.5, 0.5]]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      // v1 already has an embedding row — listUnindexed sees nothing to do —
      // but it's stuck at "title": the live scenario is a poller-time Voyage
      // 429 whose failure the fire-and-forget scheduler call in
      // cron/pollSummarizeBatch.ts had no way to report.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v1",
        channelId: "ch-1",
        embedding: [0.1, 0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
      await ctx.db.insert("summaryCache", {
        videoId: "v1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "now available" }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 100_000,
      });
    });

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(result.indexed).toBe(1);
    expect(result.error).toBeUndefined();

    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe("summary");

    const { stale: stillStale } = await t.query(internal.embeddings.listStale, {
      cursor: null,
      pageSize: 10,
    });
    expect(stillStale).toHaveLength(0);
  });

  it("reports the error truthfully when a genuinely-upgradable stale row's re-attempt fails, instead of a false success", async () => {
    vi.mocked(embedDocuments).mockRejectedValue(
      new Error("Voyage API error 429: rate limited"),
    );
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v1",
        channelId: "ch-1",
        embedding: [0.1, 0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
      // A live cached summary makes this row a genuine upgrade candidate —
      // without it, listStale would (correctly) never select v1 at all, and
      // this test would no longer be exercising a real attempt.
      await ctx.db.insert("summaryCache", {
        videoId: "v1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "now available" }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 100_000,
      });
    });

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(result.indexed).toBe(0);
    expect(result.error).toMatch(/429/);
    expect(embedDocuments).toHaveBeenCalledTimes(1);

    // Row must stay exactly as it was — no phantom write on a failed round.
    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows[0].source).toBe("title");
  });

  it("does NOT call Voyage for a title-only row with no cached summary yet (finding: this is the common case that used to spin — re-embedding an identical title text and re-reporting progress every round)", async () => {
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      // Brand-new video: cron/fetchVideos.ts wrote a title-only vector
      // before the summary exists. No summaryCache row at all — the normal,
      // expected state for a fresh video, not an anomaly to re-attempt.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v1",
        channelId: "ch-1",
        embedding: [0.1, 0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
    });

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(result.indexed).toBe(0);
    expect(result.error).toBeUndefined();
    expect(embedDocuments).not.toHaveBeenCalled();

    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe("title");
  });

  it("terminates the documented drain loop: two successive backfill calls over an unchanged corpus never both report progress", async () => {
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");
    await t.run(async (ctx) => {
      await ctx.db.insert("videoEmbeddings", {
        videoId: "v1",
        channelId: "ch-1",
        embedding: [0.1, 0.1],
        source: "title",
        embeddedAt: Date.now(),
      });
    });

    const first = await t.action(internal.embeddings.backfill, { limit: 10 });
    const second = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(first.indexed).toBe(0);
    expect(second.indexed).toBe(0);
    expect(first.done).toBe(true);
    expect(second.done).toBe(true);
    expect(embedDocuments).not.toHaveBeenCalled();
  });
});

describe("backfill — reporting", () => {
  it("propagates the error instead of reporting a false success", async () => {
    vi.mocked(embedDocuments).mockRejectedValue(
      new Error("Voyage API error 429: rate limited"),
    );
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    // Bare `{ indexed: 0 }` would be indistinguishable from "nothing left to
    // do" — that ambiguity is exactly what let the original bug hide for
    // 20+ rounds of a shell drain loop watching for `indexed === 0`.
    expect(result.indexed).toBe(0);
    expect(result.error).toMatch(/429/);
    expect(result.done).toBe(false);
  });

  it("reports the true written count on success", async () => {
    vi.mocked(embedDocuments).mockResolvedValue([[0.1, 0.2]]);
    const t = convexTest(schema, modules);
    await seedVideo(t, "v1");

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(result.indexed).toBe(1);
    expect(result.error).toBeUndefined();
    // Work was done this call; "finished" is only ever claimed by a call
    // that found nothing.
    expect(result.done).toBe(false);
  });

  it("reports zero with no error when there is nothing to index", async () => {
    const t = convexTest(schema, modules);

    const result = await t.action(internal.embeddings.backfill, { limit: 10 });

    expect(result.indexed).toBe(0);
    expect(result.error).toBeUndefined();
    expect(result.done).toBe(true);
    expect(result.cursor).toBeUndefined();
    expect(embedDocuments).not.toHaveBeenCalled();
  });
});

/**
 * Paging (finding: listUnindexed/listStale `.collect()`ed whole tables and
 * crashed dev on 2026-07-26 with "Too many bytes read in a single function
 * execution"). Page sizes are injected small so a few rows span several pages.
 */
async function seedEmbedding(
  t: ReturnType<typeof convexTest>,
  videoId: string,
  source: "title" | "summary" = "title",
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("videoEmbeddings", {
      videoId,
      channelId: "ch-1",
      embedding: [0.1],
      source,
      embeddedAt: Date.now(),
    });
  });
}

async function seedSummary(t: ReturnType<typeof convexTest>, videoId: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("summaryCache", {
      videoId,
      format: "combined",
      depth: "rapide",
      language: "auto",
      summary: JSON.stringify({ tldr: `summary of ${videoId}` }),
      cachedAt: Date.now(),
    });
  });
}

/** One vector per input text, so any batch size "succeeds". */
function embedAll() {
  vi.mocked(embedDocuments).mockImplementation(async (texts: string[]) =>
    texts.map(() => [0.5, 0.5]),
  );
}

async function embeddedIds(t: ReturnType<typeof convexTest>) {
  const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
  return rows.map((r) => r.videoId).sort();
}

describe("listUnindexed — paging", () => {
  it("finds an unindexed video that sits beyond the first page, by following the cursor", async () => {
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3"]) await seedVideo(t, id);
    for (const id of ["v0", "v1", "v2"]) await seedEmbedding(t, id);

    const first = await t.query(internal.embeddings.listUnindexed, {
      cursor: null,
      pageSize: 2,
    });
    // An empty page is not the end: the old `.collect()` contract would have
    // read this as "nothing to index".
    expect(first.unindexed).toHaveLength(0);
    expect(first.isDone).toBe(false);

    const second = await t.query(internal.embeddings.listUnindexed, {
      cursor: first.continueCursor,
      pageSize: 2,
    });
    expect(second.unindexed.map((u) => u.videoId)).toEqual(["v3"]);
    expect(second.unindexed[0]).toEqual({
      videoId: "v3",
      channelId: "ch-1",
      title: "Title for v3",
    });
  });

  it("clamps an oversized pageSize, so no caller can bring back the unbounded read", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      for (let i = 0; i < BACKFILL_PAGE_SIZE + 5; i++) {
        await ctx.db.insert("videos", { videoId: `v${i}`, channelId: "ch-1", title: `T${i}` });
      }
    });

    const page = await t.query(internal.embeddings.listUnindexed, {
      cursor: null,
      pageSize: 1_000_000,
    });
    expect(page.unindexed).toHaveLength(BACKFILL_PAGE_SIZE);
    expect(page.isDone).toBe(false);
  });
});

describe("listStale — paging", () => {
  it("finds an upgradable title row beyond the first page", async () => {
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3"]) await seedEmbedding(t, id, "title");
    await seedSummary(t, "v3");

    const first = await t.query(internal.embeddings.listStale, { cursor: null, pageSize: 2 });
    expect(first.stale).toHaveLength(0);
    expect(first.isDone).toBe(false);

    const second = await t.query(internal.embeddings.listStale, {
      cursor: first.continueCursor,
      pageSize: 2,
    });
    expect(second.stale.map((s) => s.videoId)).toEqual(["v3"]);
  });
});

describe("backfill — paging", () => {
  it("indexes videos spread over several pages in one call", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3", "v4"]) await seedVideo(t, id);

    const result = await t.action(internal.embeddings.backfill, { limit: 10, pageSize: 2 });

    expect(result.indexed).toBe(5);
    expect(result.error).toBeUndefined();
    expect(embedDocuments).toHaveBeenCalledTimes(1);
    expect(vi.mocked(embedDocuments).mock.calls[0][0]).toHaveLength(5);
    expect(await embeddedIds(t)).toEqual(["v0", "v1", "v2", "v3", "v4"]);
  });

  it("finds unindexed videos behind pages of already-indexed ones", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3", "v4", "v5"]) await seedVideo(t, id);
    for (const id of ["v0", "v1", "v2", "v3"]) await seedEmbedding(t, id, "summary");

    const result = await t.action(internal.embeddings.backfill, { limit: 10, pageSize: 2 });

    expect(result.indexed).toBe(2);
    expect(vi.mocked(embedDocuments).mock.calls[0][0]).toHaveLength(2);
    expect(await embeddedIds(t)).toEqual(["v0", "v1", "v2", "v3", "v4", "v5"]);
  });

  // Seen on the dev deployment (3,900 videos, 641 unindexed): `backfill
  // {limit: 2}` sized its pages on the limit, read 2 rows per query, hit the
  // page cap after 100 rows and returned `indexed: 0`. Honest, but dozens of
  // calls away from the first unindexed video.
  it("a small limit does not shrink the pages: one call still reaches a video far into the table", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3", "v4", "v5"]) await seedVideo(t, id);
    for (const id of ["v0", "v1", "v2", "v3", "v4"]) await seedEmbedding(t, id, "summary");

    // 3 pages × 2 rows reach v5. With pages of `limit` (1) rows, 3 pages
    // would stop at v2 and index nothing.
    const result = await t.action(internal.embeddings.backfill, {
      limit: 1,
      pageSize: 2,
      maxPages: 3,
    });

    expect(result.indexed).toBe(1);
    expect(await embeddedIds(t)).toContain("v5");
  });

  it("limit is a target, not a ceiling: every candidate of the last page read is indexed, none skipped", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3"]) await seedVideo(t, id);

    // One page holds 3 candidates for a limit of 1. The cursor moves past the
    // whole page, so all 3 must be indexed or 2 would be lost to this drain.
    const first = await t.action(internal.embeddings.backfill, { limit: 1, pageSize: 3 });
    expect(first.indexed).toBe(3);

    const second = await t.action(internal.embeddings.backfill, {
      limit: 1,
      pageSize: 3,
      cursor: first.cursor,
    });
    expect(second.indexed).toBe(1);
    expect(await embeddedIds(t)).toEqual(["v0", "v1", "v2", "v3"]);
  });

  it("does not claim the work is finished when it stops on the page cap", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3", "v4"]) await seedVideo(t, id);
    for (const id of ["v0", "v1", "v2", "v3"]) await seedEmbedding(t, id, "summary");

    // 2 pages × 2 rows reach v3; v4 is on page 3, past the cap.
    const capped = await t.action(internal.embeddings.backfill, {
      limit: 10,
      pageSize: 2,
      maxPages: 2,
    });

    // `indexed === 0` alone would read as "drained" — it is not.
    expect(capped.indexed).toBe(0);
    expect(capped.error).toBeUndefined();
    expect(capped.done).toBe(false);
    expect(capped.cursor).toEqual(expect.any(String));
    expect(embedDocuments).not.toHaveBeenCalled();

    // Resuming from the cursor makes progress instead of rescanning the
    // same capped pages.
    const resumed = await t.action(internal.embeddings.backfill, {
      limit: 10,
      pageSize: 2,
      maxPages: 2,
      cursor: capped.cursor,
    });
    expect(resumed.indexed).toBe(1);
    expect(await embeddedIds(t)).toContain("v4");
  });

  it("the documented drain loop (follow cursor until done) indexes every video exactly once, with a limit smaller than the backlog", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2", "v3", "v4"]) await seedVideo(t, id);
    for (const id of ["v1", "v3"]) await seedEmbedding(t, id, "summary");

    let cursor: string | undefined;
    let total = 0;
    let rounds = 0;
    for (;;) {
      const r = await t.action(internal.embeddings.backfill, {
        limit: 1,
        pageSize: 2,
        maxPages: 1,
        cursor,
      });
      expect(r.error).toBeUndefined();
      total += r.indexed;
      if (r.done) break;
      cursor = r.cursor;
      rounds++;
      expect(rounds).toBeLessThan(30); // a drain that never ends is the bug
    }

    expect(total).toBe(3);
    expect(await embeddedIds(t)).toEqual(["v0", "v1", "v2", "v3", "v4"]);
    // Every Voyage call embedded exactly one video, none of them twice.
    const embedded = vi.mocked(embedDocuments).mock.calls.flatMap((c) => c[0]);
    expect(embedded).toHaveLength(3);
  });

  it("phase 2 upgrades stale rows spread over several pages, and a capped phase-2 walk is not 'done' either", async () => {
    embedAll();
    const t = convexTest(schema, modules);
    // Title rows need no `videos` row to be listed, only the one that gets
    // re-embedded does. Phase 1 (one video, already indexed) ends on its
    // first page; phase 2 gets its own 3-page budget, which stops on v5 —
    // one row short of the only upgradable one.
    await seedVideo(t, "v6");
    for (const id of ["v0", "v1", "v2", "v3", "v4", "v5", "v6"]) {
      await seedEmbedding(t, id, "title");
    }
    await seedSummary(t, "v6");

    const capped = await t.action(internal.embeddings.backfill, {
      limit: 10,
      pageSize: 2,
      maxPages: 3,
    });
    expect(capped.indexed).toBe(0);
    expect(capped.done).toBe(false);
    expect(embedDocuments).not.toHaveBeenCalled();

    const resumed = await t.action(internal.embeddings.backfill, {
      limit: 10,
      pageSize: 2,
      maxPages: 3,
      cursor: capped.cursor,
    });
    expect(resumed.indexed).toBe(1);

    const rows = await t.run(async (ctx) => ctx.db.query("videoEmbeddings").collect());
    expect(rows.find((r) => r.videoId === "v6")?.source).toBe("summary");
  });

  it("on failure, hands back the cursor it started from so the next call retries the same videos", async () => {
    vi.mocked(embedDocuments).mockRejectedValue(new Error("Voyage API error 429"));
    const t = convexTest(schema, modules);
    for (const id of ["v0", "v1", "v2"]) await seedVideo(t, id);

    const failed = await t.action(internal.embeddings.backfill, { limit: 10, pageSize: 2 });
    expect(failed.error).toMatch(/429/);
    expect(failed.done).toBe(false);

    embedAll();
    const retried = await t.action(internal.embeddings.backfill, {
      limit: 10,
      pageSize: 2,
      cursor: failed.cursor,
    });
    expect(retried.indexed).toBe(3);
    expect(await embeddedIds(t)).toEqual(["v0", "v1", "v2"]);
  });

  it("rejects a malformed cursor instead of silently restarting", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.action(internal.embeddings.backfill, { limit: 10, cursor: "not-a-cursor" }),
    ).rejects.toThrow(/cursor/);
  });
});
