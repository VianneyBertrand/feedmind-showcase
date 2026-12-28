import { beforeEach, describe, expect, it } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { signUp, testDatabase } from "./signIn";

/** Leaving a larger plan: we stop paying for the creators the new one does not cover. */

const SECRET = "s3cret";
type Plan = "free" | "pro" | "premium";

async function account(custom: number) {
  const t = testDatabase();
  const userId = await signUp(t, "someone@example.com");
  await t.run(async (ctx) => {
    await ctx.db.insert("userProfiles", { userId, tier: "premium", summaryCount: 0, summaryLanguage: "auto", uiLocale: "auto" });
    // A popular one in the middle: it does not use a place.
    for (let i = 1; i <= custom; i++) {
      await ctx.db.insert("followedCreators", { userId, channelId: `UC_${i}`, channelName: `${i}`, isPopular: false });
      if (i === 2) {
        await ctx.db.insert("followedCreators", { userId, channelId: "UC_popular", channelName: "p", isPopular: true });
      }
    }
  });
  const me = t.withIdentity({ subject: userId, issuer: "test" });
  return {
    t,
    me,
    userId,
    plan: (tier: Plan) => t.mutation(api.users.updateTier, { userId, tier, secret: SECRET }),
    paid: async () =>
      (await t.query(internal.creators.getVerifiedChannelIds)).filter((id) => /^UC_(\d+|popular)$/.test(id)),
    paused: async () => (await me.query(api.creators.list)).filter((c) => c.paused).map((c) => c.channelId),
  };
}

beforeEach(() => {
  process.env.INTERNAL_API_SECRET = SECRET;
});

describe("creators past the plan's limit", () => {
  it("free pays for the first three and the popular ones, and says which are paused", async () => {
    const { plan, paid, paused } = await account(5);
    expect(await paid()).toHaveLength(6);
    expect(await paused()).toEqual([]);

    await plan("free");
    expect(await paid()).toEqual(["UC_1", "UC_2", "UC_popular", "UC_3"]);
    expect(await paused()).toEqual(["UC_4", "UC_5"]);
  });

  it("Pro pays for twenty", async () => {
    const { plan, paid, paused } = await account(22);
    await plan("pro");
    expect(await paid()).toHaveLength(21);
    expect(await paused()).toEqual(["UC_21", "UC_22"]);
  });

  it("deletes nothing: the larger plan brings them all back", async () => {
    const { plan, paid, paused } = await account(5);
    await plan("free");
    await plan("premium");
    expect(await paid()).toHaveLength(6);
    expect(await paused()).toEqual([]);
  });

  it("unfollowing one brings back the oldest paused one", async () => {
    const { me, plan, paused } = await account(5);
    await plan("free");
    const [first] = await me.query(api.creators.list);
    await me.mutation(api.creators.unfollow, { id: first._id });
    expect(await paused()).toEqual(["UC_5"]);
  });

  it("an account with no profile gets the free limit", async () => {
    const { t, paused } = await account(5);
    await t.run(async (ctx) => {
      for (const profile of await ctx.db.query("userProfiles").collect()) await ctx.db.delete(profile._id);
    });
    expect(await paused()).toEqual(["UC_4", "UC_5"]);
  });

  it("another account whose plan covers the channel still pays for it", async () => {
    const { t, plan, paid } = await account(5);
    await plan("free");
    const other = await signUp(t, "other@example.com");
    await t.run((ctx) =>
      ctx.db.insert("followedCreators", { userId: other, channelId: "UC_5", channelName: "5", isPopular: false })
    );
    expect(await paid()).toContain("UC_5");
    expect(await paid()).not.toContain("UC_4");
  });

  it("leaves them out of the daily email", async () => {
    const { t, userId, plan } = await account(5);
    await plan("free");
    const inEmail = await t.query(internal.creators.getCreatorsForDigest, { userId, includeUntagged: true });
    expect(inEmail.map((c) => c.channelId)).toEqual(["UC_1", "UC_2", "UC_popular", "UC_3"]);
  });

  it("keeps their videos in the feed, as on request, also when only that creator is shown", async () => {
    const { t, me, plan } = await account(5);
    await t.run(async (ctx) => {
      for (const n of [1, 5]) {
        await ctx.db.insert("videos", {
          channelId: `UC_${n}`, videoId: `v${n}`, title: `Video ${n}`, summarizeStatus: "pending",
          publishedAt: `2026-12-2${n}T10:00:00+00:00`,
        });
      }
    });
    await plan("free");
    const states = async (channelId?: string) =>
      (await me.query(api.feed.get, { channelId })).videos.map((v) => [v.videoId, v.summaryState]);
    expect(await states()).toEqual([["v5", "onRequest"], ["v1", "processing"]]);
    expect(await states("UC_5")).toEqual([["v5", "onRequest"]]);
  });
});
