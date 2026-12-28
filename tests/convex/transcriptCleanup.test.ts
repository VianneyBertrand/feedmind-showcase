import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");
const DAY = 24 * 60 * 60 * 1000;

async function setup(rows: { videoId: string; expiresIn: number; size: number }[]) {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const { videoId, expiresIn, size } of rows) {
      await ctx.db.insert("transcriptCache", {
        videoId, transcript: "x".repeat(size), cachedAt: 0, expiresAt: Date.now() + expiresIn,
      });
    }
  });
  const left = () =>
    t.run(async (ctx) => (await ctx.db.query("transcriptCache").collect()).map((r) => r.videoId).sort());
  return { t, left };
}

describe("cache.transcripts.cleanupExpired", () => {
  it("deletes what has expired and nothing else", async () => {
    const { t, left } = await setup([
      { videoId: "old", expiresIn: -DAY, size: 10 },
      { videoId: "older", expiresIn: -2 * DAY, size: 10 },
      { videoId: "valid", expiresIn: DAY, size: 10 },
    ]);
    expect(await t.mutation(internal.cache.transcripts.cleanupExpired)).toBe(2);
    expect(await left()).toEqual(["valid"]);
    expect(await t.mutation(internal.cache.transcripts.cleanupExpired)).toBe(0);
  });

  it("stops on size, oldest first, and goes on at the next run", async () => {
    const { t, left } = await setup(
      [1, 2, 3, 4, 5].map((n) => ({ videoId: `v${n}`, expiresIn: -(6 - n) * DAY, size: 900_000 }))
    );
    // 900,000 characters each: the third one passes the limit.
    expect(await t.mutation(internal.cache.transcripts.cleanupExpired)).toBe(3);
    expect(await left()).toEqual(["v4", "v5"]);
    expect(await t.mutation(internal.cache.transcripts.cleanupExpired)).toBe(2);
    expect(await left()).toEqual([]);
  });
});
