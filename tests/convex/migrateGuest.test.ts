import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import {
  DEMO_CREATORS_FR,
  DEMO_CREATORS_EN,
} from "../../convex/lib/demoChannels";

const modules = import.meta.glob("../../convex/**/*.ts");

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

describe("migrateGuest", () => {
  it("seeds tags and the EN demo creators by default (no locale)", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "new-user");

    const result = await user.mutation(api.migrateGuest.run, {
      feedStatuses: {},
    });

    expect(result).toEqual({ statuses: 0 });

    // Should have seeded 3 default tags
    const tags = await t.run((ctx) =>
      ctx.db
        .query("creatorTags")
        .withIndex("by_userId", (q) => q.eq("userId", "new-user"))
        .collect()
    );
    expect(tags).toHaveLength(3);
    expect(tags.map((t: { name: string }) => t.name)).toEqual(
      expect.arrayContaining(["Tech", "News", "Entertainment"])
    );

    // No locale arg → defaults to the anglophone demo list.
    const creators = await user.query(api.creators.list);
    expect(creators).toHaveLength(DEMO_CREATORS_EN.length);
    expect(creators.every((c: { isPopular: boolean }) => c.isPopular)).toBe(true);
    expect(creators.map((c: { channelId: string }) => c.channelId).sort()).toEqual(
      DEMO_CREATORS_EN.map((c) => c.channelId).sort()
    );
  });

  it("seeds the FR demo creators when locale is 'fr'", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "fr-user");

    await user.mutation(api.migrateGuest.run, {
      feedStatuses: {},
      locale: "fr",
    });

    const creators = await user.query(api.creators.list);
    expect(creators).toHaveLength(DEMO_CREATORS_FR.length);
    expect(creators.every((c: { isPopular: boolean }) => c.isPopular)).toBe(true);
    expect(creators.map((c: { channelId: string }) => c.channelId).sort()).toEqual(
      DEMO_CREATORS_FR.map((c) => c.channelId).sort()
    );
  });

  it("seeds the EN demo creators when locale is 'en'", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "en-user");

    await user.mutation(api.migrateGuest.run, {
      feedStatuses: {},
      locale: "en",
    });

    const creators = await user.query(api.creators.list);
    expect(creators).toHaveLength(DEMO_CREATORS_EN.length);
    expect(creators.every((c: { isPopular: boolean }) => c.isPopular)).toBe(true);
    expect(creators.map((c: { channelId: string }) => c.channelId).sort()).toEqual(
      DEMO_CREATORS_EN.map((c) => c.channelId).sort()
    );
  });

  it("migrates feed statuses", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "migrating-user");

    const result = await user.mutation(api.migrateGuest.run, {
      feedStatuses: {
        "vid-1": "later",
        "vid-2": "ignored",
      },
    });

    expect(result).toEqual({ statuses: 2 });

    // Verify feed statuses
    const s1 = await user.query(api.feedStatus.get, { videoId: "vid-1" });
    expect(s1?.status).toBe("later");

    const s2 = await user.query(api.feedStatus.get, { videoId: "vid-2" });
    expect(s2?.status).toBe("ignored");
  });

  it("does not re-seed for returning users with existing creators", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "returning-user");

    // Pre-existing creator
    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "returning-user",
        channelId: "existing-ch",
        channelName: "Existing",
        isPopular: false,
      });
    });

    await user.mutation(api.migrateGuest.run, {
      feedStatuses: {},
    });

    const creators = await user.query(api.creators.list);
    // Should only have the pre-existing one, no popular seeding
    expect(creators).toHaveLength(1);
    expect(creators[0].channelId).toBe("existing-ch");
  });

  // It took any number of channels: a way around the limit of `creators.follow`.
  it("refuses creators sent by the browser", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "crafty-user");

    await expect(
      user.mutation(api.migrateGuest.run, {
        // @ts-expect-error: not an argument any more
        creators: [{ channelId: "UC-any", channelName: "Any" }],
        feedStatuses: {},
      })
    ).rejects.toThrow();
    expect(await user.query(api.creators.list)).toEqual([]);
  });
});
