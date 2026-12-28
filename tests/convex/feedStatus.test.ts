import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

describe("feedStatus.setAction", () => {
  it("favorite toggles on and off", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-fav");

    // First toggle: on
    const r1 = await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "favorite",
    });
    expect(r1).toMatchObject({ videoId: "vid-1", isFavorite: true });

    // Second toggle: off
    const r2 = await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "favorite",
    });
    expect(r2).toMatchObject({ videoId: "vid-1", isFavorite: false });
  });

  it("status actions create and update correctly", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-status");

    // Mark as later
    await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "later",
    });

    let status = await user.query(api.feedStatus.get, { videoId: "vid-1" });
    expect(status?.status).toBe("later");

    // Mark as ignored
    await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "ignore",
    });

    status = await user.query(api.feedStatus.get, { videoId: "vid-1" });
    expect(status?.status).toBe("ignored");

    // Reset
    await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "reset",
    });

    status = await user.query(api.feedStatus.get, { videoId: "vid-1" });
    expect(status?.status).toBe("new");
  });

  it("favorite does not change status", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-fav-status");

    // Set to later first
    await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "later",
    });

    // Toggle favorite
    await user.mutation(api.feedStatus.setAction, {
      videoId: "vid-1",
      action: "favorite",
    });

    const status = await user.query(api.feedStatus.get, { videoId: "vid-1" });
    expect(status?.status).toBe("later");
    expect(status?.isFavorite).toBe(true);
  });

  it("countFavorites counts only favorites visible in the feed", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-count");

    expect(await user.query(api.feedStatus.countFavorites)).toBe(0);

    // Videos: v1/v2 belong to ch-1 (followed), v-unfollowed to ch-2 (not followed)
    await t.run(async (ctx) => {
      await ctx.db.insert("videos", { channelId: "ch-1", videoId: "v1", title: "Video 1" });
      await ctx.db.insert("videos", { channelId: "ch-1", videoId: "v2", title: "Video 2" });
      await ctx.db.insert("videos", { channelId: "ch-2", videoId: "v-unfollowed", title: "Video 3" });
      await ctx.db.insert("followedCreators", {
        userId: "user-count",
        channelId: "ch-1",
        channelName: "Channel 1",
        isPopular: false,
      });
    });

    await user.mutation(api.feedStatus.setAction, { videoId: "v1", action: "favorite" });
    await user.mutation(api.feedStatus.setAction, { videoId: "v2", action: "favorite" });
    await user.mutation(api.feedStatus.setAction, { videoId: "v3", action: "later" });
    // Favorites that must NOT count: video from an unfollowed channel, video absent from `videos`
    await user.mutation(api.feedStatus.setAction, { videoId: "v-unfollowed", action: "favorite" });
    await user.mutation(api.feedStatus.setAction, { videoId: "v-ghost", action: "favorite" });

    expect(await user.query(api.feedStatus.countFavorites)).toBe(2);
  });
});
