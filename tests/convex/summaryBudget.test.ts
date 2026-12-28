import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { FREE_MAX_SUMMARIES, FREE_SHORTS_PER_DAY } from "../../convex/lib/tierLimits";

/** Summaries of a signed-in user: counted before they are paid for, or refused. */

const modules = import.meta.glob("../../convex/**/*.ts");
process.env.INTERNAL_API_SECRET = "test-secret";
const secret = "test-secret";

async function setup(summaryCount = 0) {
  const t = convexTest(schema, modules);
  await t.run((ctx) =>
    ctx.db.insert("userProfiles", {
      userId: "u", tier: "free", summaryCount, summaryLanguage: "auto", uiLocale: "auto",
    })
  );
  const take = (short: boolean, limited = true) =>
    t.mutation(api.usageTracking.consumeSummary, { userId: "u", short, limited, secret });
  const giveBack = (short: boolean) => t.mutation(api.usageTracking.giveBackSummary, { userId: "u", short, secret });
  const count = async () => (await t.run((ctx) => ctx.db.query("userProfiles").first()))!.summaryCount;
  const shorts = () => t.run(async (ctx) => (await ctx.db.query("usageTracking").collect()).map((r) => r.count));
  return { t, take, giveBack, count, shorts };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a regular video", () => {
  it("counts, up to the last free one", async () => {
    const { take, count } = await setup(FREE_MAX_SUMMARIES - 1);
    expect(await take(false)).toEqual({ allowed: true });
    expect(await take(false)).toEqual({ allowed: false, reason: "total", limit: FREE_MAX_SUMMARIES });
    expect(await count()).toBe(FREE_MAX_SUMMARIES);
  });

  it("two at once do not share the last one", async () => {
    const { take, count } = await setup(FREE_MAX_SUMMARIES - 1);
    const answers = await Promise.all([take(false), take(false)]);
    expect(answers.filter((a) => a.allowed)).toHaveLength(1);
    expect(await count()).toBe(FREE_MAX_SUMMARIES);
  });

  it("has no limit for a paid plan or the owner", async () => {
    const { take } = await setup(5000);
    expect(await take(false, false)).toEqual({ allowed: true });
  });

  it("is given back, never below zero", async () => {
    const { take, giveBack, count } = await setup();
    await take(false);
    await giveBack(false);
    await giveBack(false);
    expect(await count()).toBe(0);
  });
});

describe("a video under a minute", () => {
  it("leaves the 50 alone, and has its own limit, a new one each day", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T10:00:00Z") });
    const { take, count, shorts } = await setup(FREE_MAX_SUMMARIES);
    for (let i = 0; i < FREE_SHORTS_PER_DAY; i++) expect(await take(true)).toEqual({ allowed: true });
    expect(await take(true)).toEqual({ allowed: false, reason: "shorts", limit: FREE_SHORTS_PER_DAY });
    expect(await take(true, false)).toEqual({ allowed: true });
    expect(await count()).toBe(FREE_MAX_SUMMARIES);

    vi.setSystemTime(new Date("2026-12-28T00:00:01Z"));
    expect(await take(true)).toEqual({ allowed: true });
    expect(await shorts()).toEqual([FREE_SHORTS_PER_DAY + 1, 1]);
  });

  it("is given back", async () => {
    const { take, giveBack, shorts } = await setup();
    await take(true);
    await giveBack(true);
    expect(await shorts()).toEqual([0]);
  });
});

it("refuses to count for someone without a profile, rather than not count", async () => {
  const t = convexTest(schema, modules);
  await expect(
    t.mutation(api.usageTracking.consumeSummary, { userId: "nobody", short: false, limited: true, secret })
  ).rejects.toThrow("not found");
});
