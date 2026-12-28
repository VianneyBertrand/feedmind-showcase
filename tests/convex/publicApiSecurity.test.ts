import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

/**
 * The public Convex surface.
 *
 * These functions are `query`/`mutation` — publicly callable by anyone who
 * knows the deployment URL, and it ships in the client bundle — because
 * `fetchQuery`/`fetchMutation` from Next.js cannot call the `internal*`
 * variants. The shared secret is the only thing standing between a browser and
 * the content that feeds the feed tiles, the public summary page and the
 * digest emails.
 *
 * So the load-bearing assertions here are the negative ones: a call without a
 * secret, and a call with the wrong one, must both be refused.
 */

const modules = import.meta.glob("../../convex/**/*.ts");

process.env.INTERNAL_API_SECRET = "test-secret";
const SECRET = "test-secret";

const SUMMARY = JSON.stringify({ content: "Body.", tldr: "Takeaway.", rawContent: "raw" });

// ---------------------------------------------------------------------------
// Writes — the injection vector
// ---------------------------------------------------------------------------

describe("cache writes reject unauthenticated callers", () => {
  it("summaries.set refuses a call with no secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      // @ts-expect-error — intentionally omitting the required secret arg
      t.mutation(api.cache.summaries.set, {
        videoId: "vid", format: "combined", depth: "rapide", language: "auto", summary: SUMMARY,
      })
    ).rejects.toThrow();
  });

  it("summaries.set refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(api.cache.summaries.set, {
        videoId: "vid", format: "combined", depth: "rapide", language: "auto",
        summary: SUMMARY, secret: "not-the-secret",
      })
    ).rejects.toThrow();
  });

  it("summaries.set accepts the trusted backend", async () => {
    const t = convexTest(schema, modules);

    await t.mutation(api.cache.summaries.set, {
      videoId: "vid", format: "combined", depth: "rapide", language: "auto",
      summary: SUMMARY, secret: SECRET,
    });

    const row = await t.query(api.cache.summaries.get, {
      videoId: "vid", format: "combined", depth: "rapide", language: "auto", secret: SECRET,
    });
    expect(row?.summary).toBe(SUMMARY);
  });

  it("transcripts.set refuses a wrong secret", async () => {
    // The auto-summarize cron reads this cache *before* fetching, so a poisoned
    // entry becomes the transcript the model summarises.
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(api.cache.transcripts.set, {
        videoId: "vid", transcript: "{}", secret: "not-the-secret",
      })
    ).rejects.toThrow();
  });

  it("thumbnailColors.set refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(api.cache.thumbnailColors.set, {
        videoId: "vid", hex: "#000000", secret: "not-the-secret",
      })
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Reads — paid AI output should not be enumerable
// ---------------------------------------------------------------------------

describe("cache reads reject unauthenticated callers", () => {
  it("summaries.get refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.query(api.cache.summaries.get, {
        videoId: "vid", format: "combined", depth: "rapide", language: "auto",
        secret: "not-the-secret",
      })
    ).rejects.toThrow();
  });

  it("summaries.getByVideoId refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.query(api.cache.summaries.getByVideoId, {
        videoId: "vid", depth: "rapide", secret: "not-the-secret",
      })
    ).rejects.toThrow();
  });

  it("transcripts.get refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.query(api.cache.transcripts.get, { videoId: "vid", secret: "not-the-secret" })
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// A missing env var must fail closed, never open
// ---------------------------------------------------------------------------

describe("an unset INTERNAL_API_SECRET fails closed", () => {
  it("refuses even a matching-looking secret when the deployment has none", async () => {
    const t = convexTest(schema, modules);
    const saved = process.env.INTERNAL_API_SECRET;
    delete process.env.INTERNAL_API_SECRET;

    try {
      await expect(
        t.mutation(api.cache.summaries.set, {
          videoId: "vid", format: "combined", depth: "rapide", language: "auto",
          summary: SUMMARY, secret: "",
        })
      ).rejects.toThrow();
    } finally {
      process.env.INTERNAL_API_SECRET = saved;
    }
  });
});

// ---------------------------------------------------------------------------
// Anonymous writes into shared tables
// ---------------------------------------------------------------------------

describe("creators.fetchNewCreatorVideos requires a session", () => {
  it("refuses an anonymous caller", async () => {
    // It fetches an arbitrary channel's RSS and inserts into the shared
    // `videos` table. Every legitimate call site already sits behind an
    // authenticated follow, so requiring a session refuses nobody real.
    const t = convexTest(schema, modules);

    await expect(
      t.action(api.creators.fetchNewCreatorVideos, { channelId: "UC-whatever" })
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// The count of a user's summaries
// ---------------------------------------------------------------------------

describe.each(["consumeSummary", "giveBackSummary"] as const)("usageTracking.%s rejects untrusted callers", (name) => {
  const args = { userId: "u", short: false, ...(name === "consumeSummary" && { limited: false }) };
  const call = (extra: { secret?: string }) =>
    convexTest(schema, modules).mutation(api.usageTracking[name], { ...args, ...extra } as never);

  it("no secret", async () => {
    await expect(call({})).rejects.toThrow(/secret/);
  });

  it("a wrong secret", async () => {
    await expect(call({ secret: "not-the-secret" })).rejects.toThrow(/Invalid internal secret/);
  });

  it("no secret set on the deployment", async () => {
    const saved = process.env.INTERNAL_API_SECRET;
    delete process.env.INTERNAL_API_SECRET;
    try {
      await expect(call({ secret: "" })).rejects.toThrow();
    } finally {
      process.env.INTERNAL_API_SECRET = saved;
    }
  });
});
