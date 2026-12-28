import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

describe("feed.get — favoritesOnly", () => {
  it("returns favorites even when older than the follow date or beyond the first page", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-feed");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-feed",
        channelId: "ch-1",
        channelName: "Channel 1",
        isPopular: false,
      });
      // 25 recent videos fill the first page (pageSize 20)
      for (let i = 0; i < 25; i++) {
        await ctx.db.insert("videos", {
          channelId: "ch-1",
          videoId: `recent-${i}`,
          title: `Recent ${i}`,
          publishedAt: `2026-07-${String((i % 20) + 1).padStart(2, "0")}T10:00:00+00:00`,
        });
      }
      // Favorite published long BEFORE the follow date: the regular feed window
      // excludes it, but the favorites view must still show it
      await ctx.db.insert("videos", {
        channelId: "ch-1",
        videoId: "old-fav",
        title: "Old favorite",
        publishedAt: "2020-01-01T00:00:00+00:00",
      });
    });

    await user.mutation(api.feedStatus.setAction, { videoId: "old-fav", action: "favorite" });

    const page = await user.query(api.feed.get, { favoritesOnly: true });
    expect(page.videos.map((v) => v.videoId)).toEqual(["old-fav"]);
    expect(page.hasMore).toBe(false);
  });

  it("favoritesOnly ignores favorites from unfollowed channels", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-feed-2");

    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-feed-2",
        channelId: "ch-1",
        channelName: "Channel 1",
        isPopular: false,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-2",
        videoId: "foreign-fav",
        title: "Video from unfollowed channel",
        publishedAt: "2026-07-20T10:00:00+00:00",
      });
    });

    await user.mutation(api.feedStatus.setAction, { videoId: "foreign-fav", action: "favorite" });

    const page = await user.query(api.feed.get, { favoritesOnly: true });
    expect(page.videos).toEqual([]);
  });
});

// Characterization test: pins the exact enrichment shape of feed.get BEFORE
// the enrichment block is extracted into a shared helper (convex/lib/enrichVideos.ts).
// This must keep passing, unchanged, after the extraction — it is the real
// regression barrier, since the favoritesOnly tests above never touch
// channelName/tagName/takeaway/isFavorite/status/summaryState.
describe("feed.get — enrichment (characterization)", () => {
  it("enriches a video with channel, tag, takeaway, favorite, status and summary state", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-enrich-char");

    await t.run(async (ctx) => {
      const tagId = await ctx.db.insert("creatorTags", {
        userId: "user-enrich-char",
        name: "Dev",
        position: 0,
        digestIncluded: true,
      });

      await ctx.db.insert("followedCreators", {
        userId: "user-enrich-char",
        channelId: "ch-char",
        channelName: "Characterization Channel",
        tagId,
        isPopular: false,
      });

      await ctx.db.insert("videos", {
        channelId: "ch-char",
        videoId: "char-1",
        title: "Characterization video",
        publishedAt: "2026-07-10T10:00:00+00:00",
      });

      await ctx.db.insert("summaryCache", {
        videoId: "char-1",
        format: "combined",
        depth: "rapide",
        language: "auto",
        summary: JSON.stringify({ tldr: "This is the takeaway." }),
        cachedAt: Date.now(),
        expiresAt: Date.now() + 1000,
      });

    });

    await user.mutation(api.feedStatus.setAction, { videoId: "char-1", action: "favorite" });

    const page = await user.query(api.feed.get, {});
    expect(page.videos).toHaveLength(1);
    const video = page.videos[0];

    expect(video.channelName).toBe("Characterization Channel");
    expect(video.tagName).toBe("Dev");
    expect(video.takeaway).toBe("This is the takeaway.");
    expect(video.isFavorite).toBe(true);
    expect(video.status).toBe("new");
    expect(video.summaryState).toBe("ready");
  });
});
