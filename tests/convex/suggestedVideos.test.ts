import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import { getDemoCreatorSeeds } from "../../convex/lib/demoChannels";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");
const [{ channelId }] = getDemoCreatorSeeds("en");

/** The newest video has no summary yet, the one before has. */
async function seeded() {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    for (const [videoId, day] of [["older", "24"], ["summed", "25"], ["waiting", "26"]]) {
      await ctx.db.insert("videos", {
        channelId,
        videoId,
        title: videoId,
        publishedAt: `2026-12-${day}T10:00:00+00:00`,
        durationSeconds: 600,
      });
    }
    for (const videoId of ["older", "summed"]) {
      await ctx.db.insert("summaryCache", {
        videoId,
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ content: "word ".repeat(460), tldr: "The point.", rawContent: "" }),
        cachedAt: 0,
      });
    }
  });
  return t;
}

describe("creators.suggestedVideos", () => {
  it("gives the latest video that has a summary, one per creator", async () => {
    const user = (await seeded()).withIdentity({ subject: "user-a", issuer: "test" });
    expect(await user.query(api.creators.suggestedVideos, { locale: "en" })).toEqual([
      { channelId, title: "summed", readingMinutes: 2, durationSeconds: 600 },
    ]);
    expect(await user.query(api.creators.suggestedVideos, { locale: "fr" })).toEqual([]);
  });

  it("never advertises a video that following would not bring", async () => {
    const t = await seeded();
    await t.run((ctx) =>
      ctx.db.insert("videos", { channelId, videoId: "newest", title: "newest", publishedAt: "2026-12-27T10:00:00+00:00" })
    );
    const user = t.withIdentity({ subject: "user-a", issuer: "test" });
    expect(await user.query(api.creators.suggestedVideos, { locale: "en" })).toEqual([]);
  });

  it("gives nothing to someone who is not signed in", async () => {
    expect(await (await seeded()).query(api.creators.suggestedVideos, { locale: "en" })).toEqual([]);
  });
});
