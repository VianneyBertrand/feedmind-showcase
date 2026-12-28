import { convexTest } from "convex-test";
import { afterEach, describe, it, expect, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function seed() {
  const t = convexTest(schema, modules);
  await t.mutation(internal.videos.insertBatch, {
    videos: ["known", "fresh", "live"].map((videoId, i) => ({
      channelId: "ch",
      videoId,
      title: videoId,
      publishedAt: `2026-12-2${i}T10:00:00+00:00`,
    })),
  });
  await t.mutation(internal.videos.setDurations, {
    durations: [{ videoId: "known", seconds: 60 }],
  });
  const lengthOf = (videoId: string) =>
    t.run(async (ctx) =>
      (await ctx.db.query("videos").withIndex("by_videoId", (q) => q.eq("videoId", videoId)).first())
        ?.durationSeconds
    );
  return { t, lengthOf };
}

describe("videos.fillDurations", () => {
  it("asks only for missing lengths and leaves a live stream unknown", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test");
    const fetchMock = vi.fn(async (url: string) => {
      expect(decodeURIComponent(url)).not.toContain("known");
      return new Response(
        JSON.stringify({
          items: [
            { id: "fresh", contentDetails: { duration: "PT33M9S" } },
            { id: "live", contentDetails: { duration: "P0D" } },
          ],
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const { t, lengthOf } = await seed();

    const result = await t.action(internal.videos.fillDurations, {});

    expect(result).toMatchObject({ missing: 2, filled: 1, done: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await lengthOf("fresh")).toBe(1989);
    expect(await lengthOf("live")).toBeNull();
    expect(await lengthOf("known")).toBe(60);
  });

  it("fails loudly when YouTube refuses, instead of reporting nothing to do", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 403 })));
    const { t } = await seed();
    await expect(t.action(internal.videos.fillDurations, {})).rejects.toThrow("403");
  });
});

describe("videos.discardSummary", () => {
  it("removes the row and keeps the retry cron away", async () => {
    const { t } = await seed();
    await t.mutation(internal.cache.summaries.setInternal, {
      videoId: "fresh", depth: "rapide", language: "auto", summary: "{}",
    });
    expect(await t.mutation(internal.videos.discardSummary, { videoId: "fresh" })).toEqual({ deleted: 1 });
    expect(await t.query(internal.cache.summaries.getByVideoIdInternal, { videoId: "fresh", depth: "rapide" })).toBeNull();
    const retry = await t.query(internal.videos.getFailedVideos, {
      maxAttempts: 3, limit: 10, channelIds: ["UC_a"],
    });
    expect(retry).toHaveLength(0);
  });
});
