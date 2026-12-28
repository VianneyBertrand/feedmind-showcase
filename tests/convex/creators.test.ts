import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { UNKNOWN_CHANNEL } from "../../convex/lib/errors";
import { DEMO_CREATORS_FR } from "../../convex/lib/demoChannels";

const modules = import.meta.glob("../../convex/**/*.ts");

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

/** What `creators.search` stores: the only source of a channel's name. */
async function storeSearch(t: ReturnType<typeof convexTest>, words: string, ids: string[]) {
  await t.run((ctx) =>
    ctx.db.insert("searchCache", {
      query: `channel:${words}`,
      results: ids.map((id) => ({
        channelId: id, channelTitle: `YouTube ${id}`, description: "", thumbnailUrl: `https://yt3.ggpht.com/${id}`,
      })),
      expiresAt: 0,
    })
  );
}
const FOUND = [1, 2, 3, 4].flatMap((i) => [`ch-${i}`, `custom-${i}`]);

describe("creators.follow — tier limits", () => {
  it("free user can follow up to 3 custom creators", async () => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "found", FOUND);
    const user = asUser(t, "user-free");

    // Create a free profile
    // Insert profile directly to avoid scheduler side-effects
    await t.run(async (ctx) => {
      await ctx.db.insert("userProfiles", {
        userId: "user-free", tier: "free", summaryCount: 0,
        summaryLanguage: "auto", uiLocale: "auto",
      });
    });

    // Follow 3 creators — should succeed
    for (let i = 1; i <= 3; i++) {
      await user.mutation(api.creators.follow, {
        channelId: `ch-${i}`,
        search: "found",
      });
    }

    // 4th creator — should throw
    await expect(
      user.mutation(api.creators.follow, {
        channelId: "ch-4",
        search: "found",
      })
    ).rejects.toThrow(/limit/i);
  });

  it("cannot follow the same creator twice", async () => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "found", FOUND);
    const user = asUser(t, "user-dup");

    await t.run(async (ctx) => {
      await ctx.db.insert("userProfiles", {
        userId: "user-dup", tier: "free", summaryCount: 0,
        summaryLanguage: "auto", uiLocale: "auto",
      });
    });
    await user.mutation(api.creators.follow, {
      channelId: "ch-1",
        search: "found",
    });

    await expect(
      user.mutation(api.creators.follow, {
        channelId: "ch-1",
        search: "found",
      })
    ).rejects.toThrow(/already/i);
  });

  it("popular creators don't count toward the limit", async () => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "found", FOUND);
    const user = asUser(t, "user-popular");

    await t.run(async (ctx) => {
      await ctx.db.insert("userProfiles", {
        userId: "user-popular", tier: "free", summaryCount: 0,
        summaryLanguage: "auto", uiLocale: "auto",
      });
    });

    // Insert a popular creator directly (simulates seeding)
    await t.run(async (ctx) => {
      await ctx.db.insert("followedCreators", {
        userId: "user-popular",
        channelId: "popular-1",
        channelName: "Popular Creator",
        isPopular: true,
      });
    });

    // Should still be able to follow 3 custom creators
    for (let i = 1; i <= 3; i++) {
      await user.mutation(api.creators.follow, {
        channelId: `custom-${i}`,
        search: "found",
      });
    }

    const all = await user.query(api.creators.list);
    expect(all).toHaveLength(4); // 1 popular + 3 custom
  });
});

describe("creators.follow: the name and picture everyone sees", () => {
  it("come from the stored search, whatever its case and age", async () => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "some words", ["UC-a", "UC-b"]);
    await asUser(t, "u").mutation(api.creators.follow, { channelId: "UC-b", search: " Some Words " });

    expect(await t.query(api.creators.getByChannelId, { channelId: "UC-b" })).toEqual({
      channelName: "YouTube UC-b",
      channelThumbnail: "https://yt3.ggpht.com/UC-b",
    });
  });

  it("come from our own list for its creators, without a search", async () => {
    const t = convexTest(schema, modules);
    const [{ channelId, channelName }] = DEMO_CREATORS_FR;
    await asUser(t, "u").mutation(api.creators.follow, { channelId });
    expect(await t.query(api.creators.getByChannelId, { channelId })).toMatchObject({ channelName });
  });

  it("cannot be sent by the browser", async () => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "found", ["UC-a"]);
    await expect(
      // @ts-expect-error: not an argument any more
      asUser(t, "u").mutation(api.creators.follow, { channelId: "UC-a", search: "found", channelName: "Forged" })
    ).rejects.toThrow();
  });

  it.each([undefined, "found", "never searched"])("a channel that search %j did not find is refused", async (search) => {
    const t = convexTest(schema, modules);
    await storeSearch(t, "found", ["UC-a"]);
    const user = asUser(t, "u");
    await expect(user.mutation(api.creators.follow, { channelId: "UC-x", search })).rejects.toThrow(UNKNOWN_CHANNEL);
    expect(await user.query(api.creators.list)).toEqual([]);
  });
});
