import { convexTest } from "convex-test";
import { describe, it, expect, vi, afterEach } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

describe("search.hydrate", () => {
  it("keeps only videos from channels the caller follows", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-search");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-search",
        channelId: "ch-mine",
        channelName: "Mine",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-mine",
        videoId: "mine-1",
        title: "Rate limiting explained",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
      await ctx.db.insert("videos", {
        channelId: "ch-other",
        videoId: "other-1",
        title: "Rate limiting elsewhere",
        publishedAt: "2026-07-02T10:00:00+00:00",
      });
    });

    const result = await user.query(internal.search.hydrate, {
      videoIds: ["mine-1", "other-1"],
      scores: [{ videoId: "mine-1", score: 0.9 }, { videoId: "other-1", score: 0.95 }],
      query: "rate limiting",
    });

    expect(result.videos.map((v) => v.videoId)).toEqual(["mine-1"]);
  });

  it("returns nothing for an unauthenticated caller", async () => {
    const t = convexTest(schema, modules);
    const result = await t.query(internal.search.hydrate, {
      videoIds: ["any"],
      scores: [],
      query: "test",
    });
    expect(result.videos).toEqual([]);
  });

  it("enriches results with favorite status and takeaway, like feed.get", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-enrich");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-enrich",
        channelId: "ch-1",
        channelName: "Chan One",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "vid-1",
        title: "Bun in 100 seconds",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
      await ctx.db.insert("summaryCache", {
        videoId: "vid-1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "Bun is fast." }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 1000,
      });
    });

    await user.mutation(api.feedStatus.setAction, { videoId: "vid-1", action: "favorite" });

    const result = await user.query(internal.search.hydrate, {
      videoIds: ["vid-1"],
      scores: [{ videoId: "vid-1", score: 0.9 }],
      query: "bun",
    });

    expect(result.videos[0].isFavorite).toBe(true);
    expect(result.videos[0].takeaway).toBe("Bun is fast.");
    expect(result.videos[0].channelName).toBe("Chan One");
  });

  // NOTE: this does NOT exercise the 64-channel vectorSearch filter cap — that
  // branch (`useFilter` in search.ts's `semantic`) lives entirely in the
  // action, and convex-test's in-memory vectorSearch simulation doesn't
  // enforce Convex's real 64-expression limit, so there is nothing here that
  // would fail if the cap branch were removed. What this DOES cover, and
  // covers legitimately: `hydrate` enforces channel ownership purely from
  // `followedCreators`, independent of how many channels are followed or
  // what the caller claims via `videoIds`/`scores` — which is exactly the
  // property the cap fallback in `semantic` relies on ("let hydrate
  // post-filter on ownership instead"). It was previously mislabeled as
  // covering the cap itself; it doesn't, and is otherwise a duplicate of the
  // first test in this file at smaller channel counts.
  it("enforces channel ownership regardless of follow-list size", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-many");

    await t.run(async (ctx) => {
      for (let i = 0; i < 70; i++) {
        await ctx.db.insert("followedCreators", {
          userId: "user-many",
          channelId: `ch-${i}`,
          channelName: `Chan ${i}`,
          isPopular: false,
        });
        await ctx.db.insert("videos", {
          channelId: `ch-${i}`,
          videoId: `vid-${i}`,
          title: `Rate limiting part ${i}`,
          publishedAt: "2026-07-01T10:00:00+00:00",
        });
      }
      await ctx.db.insert("videos", {
        channelId: "ch-foreign",
        videoId: "vid-foreign",
        title: "Rate limiting from a stranger",
        publishedAt: "2026-07-02T10:00:00+00:00",
      });
    });

    const result = await user.query(internal.search.hydrate, {
      videoIds: ["vid-0", "vid-foreign"],
      scores: [
        { videoId: "vid-0", score: 0.8 },
        { videoId: "vid-foreign", score: 0.99 },
      ],
      query: "rate limiting",
    });

    const ids = result.videos.map((v) => v.videoId);
    expect(ids).toContain("vid-0");
    expect(ids).not.toContain("vid-foreign");
  });

  // Finding: the UI rendered `results.length` as the total match count, which
  // lies once the MAX_RESULTS cap (30) is hit — "30 résultats" reads as
  // complete even when hundreds matched. `truncated` lets the caller know.
  it("reports truncated:true and caps output at 30 when more than 30 videos match", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-lots");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-lots",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      for (let i = 0; i < 40; i++) {
        await ctx.db.insert("videos", {
          channelId: "ch-1",
          videoId: `vid-${i}`,
          title: `Rate limiting part ${i}`,
          publishedAt: "2026-07-01T10:00:00+00:00",
        });
      }
    });

    const result = await user.query(internal.search.hydrate, {
      videoIds: [],
      scores: [],
      query: "rate limiting",
    });

    expect(result.videos).toHaveLength(30);
    expect(result.truncated).toBe(true);
  });

  it("reports truncated:false when the matched set fits within the cap", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-few");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-few",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "vid-1",
        title: "Rate limiting explained",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
    });

    const result = await user.query(internal.search.hydrate, {
      videoIds: [],
      scores: [],
      query: "rate limiting",
    });

    expect(result.videos).toHaveLength(1);
    expect(result.truncated).toBe(false);
  });
});

/**
 * Mocked at the convex/lib/voyage module boundary (no network call) — same
 * technique as tests/convex/embeddings.test.ts. `semantic` is an action, so
 * convex-test's real (in-memory) ctx.vectorSearch still runs against
 * whatever embeddings we seed; only the query embedding itself is faked.
 */
vi.mock("../../convex/lib/voyage", async () => {
  const actual = await vi.importActual<typeof import("../../convex/lib/voyage")>(
    "../../convex/lib/voyage",
  );
  return { ...actual, embedQuery: vi.fn() };
});

import { embedQuery } from "../../convex/lib/voyage";

describe("search.semantic", () => {
  afterEach(() => {
    vi.mocked(embedQuery).mockReset();
    delete process.env.VOYAGE_API_KEY;
  });

  it("returns empty without calling the embedding API below the minimum query length", async () => {
    process.env.VOYAGE_API_KEY = "test-key";
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-short");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-short",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
    });

    const result = await user.action(api.search.semantic, { query: "ab" });

    expect(result).toEqual({ videos: [], degraded: false, truncated: false });
    expect(embedQuery).not.toHaveBeenCalled();
  });

  it("maps vector hits back to the correct videoId and score, ranked by similarity", async () => {
    process.env.VOYAGE_API_KEY = "test-key";
    vi.mocked(embedQuery).mockResolvedValue([1, 0, 0, 0]);

    const t = convexTest(schema, modules);
    const user = asUser(t, "user-vec");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-vec",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "close-video",
        title: "Alpha video",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "mid-video",
        title: "Beta video",
        publishedAt: "2026-07-02T10:00:00+00:00",
      });
      // Exact match with the (mocked) query vector: cosine similarity 1.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "close-video",
        channelId: "ch-1",
        embedding: [1, 0, 0, 0],
        source: "title",
        embeddedAt: Date.now(),
      });
      // Cosine similarity 0.8 — comfortably over MIN_VECTOR_SCORE, so this
      // test isolates ordering rather than doubling as a threshold test.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "mid-video",
        channelId: "ch-1",
        embedding: [0.8, 0.6, 0, 0],
        source: "title",
        embeddedAt: Date.now(),
      });
    });

    // "xylophone" matches neither title, so both results can only come from
    // the vector path — proving the score/videoId pairing, not the title pass.
    const result = await user.action(api.search.semantic, { query: "xylophone" });

    expect(result.degraded).toBe(false);
    expect(result.videos.map((v) => v.videoId)).toEqual(["close-video", "mid-video"]);
  });

  it("drops vector hits below the relevance floor instead of padding the results", async () => {
    process.env.VOYAGE_API_KEY = "test-key";
    vi.mocked(embedQuery).mockResolvedValue([1, 0, 0, 0]);

    const t = convexTest(schema, modules);
    const user = asUser(t, "user-floor");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-floor",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "unrelated-video",
        title: "Beta video",
        publishedAt: "2026-07-02T10:00:00+00:00",
      });
      // Orthogonal to the query vector: cosine 0. vectorSearch still returns
      // it — it always yields its N nearest neighbours however far away they
      // are — so only the score floor can keep it out of the results.
      await ctx.db.insert("videoEmbeddings", {
        videoId: "unrelated-video",
        channelId: "ch-1",
        embedding: [0, 1, 0, 0],
        source: "title",
        embeddedAt: Date.now(),
      });
    });

    // Matches no title either, so a query the corpus cannot answer must come
    // back genuinely empty rather than filled with its least-distant rows.
    const result = await user.action(api.search.semantic, { query: "xylophone" });

    expect(result.degraded).toBe(false);
    expect(result.videos).toEqual([]);
  });

  it("degrades to title-only search when the embedding call throws", async () => {
    process.env.VOYAGE_API_KEY = "test-key";
    vi.mocked(embedQuery).mockRejectedValue(new Error("Voyage API error 429: rate limited"));

    const t = convexTest(schema, modules);
    const user = asUser(t, "user-degraded");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-degraded",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "vid-1",
        title: "Rate limiting explained",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
    });

    const result = await user.action(api.search.semantic, { query: "rate limiting" });

    expect(result.degraded).toBe(true);
    expect(result.videos.map((v) => v.videoId)).toEqual(["vid-1"]);
  });

  it("degrades to title-only search and warns when VOYAGE_API_KEY is not configured", async () => {
    delete process.env.VOYAGE_API_KEY;
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-nokey");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-nokey",
        channelId: "ch-1",
        channelName: "Chan",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "vid-1",
        title: "Rate limiting explained",
        publishedAt: "2026-07-01T10:00:00+00:00",
      });
    });

    const result = await user.action(api.search.semantic, { query: "rate limiting" });

    expect(result.degraded).toBe(true);
    expect(result.videos.map((v) => v.videoId)).toEqual(["vid-1"]);
    expect(embedQuery).not.toHaveBeenCalled();
  });
});
