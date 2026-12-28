import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import betterAuthTest from "@convex-dev/better-auth/test";
import { components, internal } from "../../convex/_generated/api";
import { emailInToken } from "../../convex/auth";
import { DEMO_CHANNEL_IDS } from "../../convex/lib/demoChannels";
import { generateSummary } from "../../convex/lib/summarize";
import schema from "../../convex/schema";

/** No summary is paid for on behalf of an account whose email is not checked. */

const modules = import.meta.glob("../../convex/**/*.ts");
process.env.SITE_URL = "http://localhost:3000"; // read by convex/auth.ts at load

vi.mock("../../convex/lib/summarize", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../convex/lib/summarize")>()),
  generateSummary: vi.fn(async () => ({ content: "Body.", tldr: "Takeaway.", rawContent: "raw" })),
}));
vi.mock("../../convex/lib/transcript", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../convex/lib/transcript")>()),
  fetchTranscript: vi.fn(async () => ({ fullText: "text", language: "en", segments: [] })),
}));

const HOUR = 60 * 60 * 1000;

async function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);

  async function account(emailVerified: boolean, channelId: string) {
    return t.run(async (ctx) => {
      const user = await ctx.runMutation(components.betterAuth.adapter.create, {
        input: {
          model: "user",
          data: { name: "x", email: `${channelId}@example.com`, emailVerified, createdAt: 0, updatedAt: 0 },
        },
      });
      await ctx.db.insert("followedCreators", {
        userId: user._id, channelId, channelName: channelId, isPopular: false,
      });
      return user._id as string;
    });
  }
  return {
    t,
    checked: await account(true, "UC_checked"),
    unchecked: await account(false, "UC_unchecked"),
  };
}

const feedOf = (channelId: string) => `<feed><entry>
  <yt:videoId>v_${channelId}</yt:videoId><title>Title</title>
  <published>${new Date().toISOString()}</published></entry></feed>`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("CRONS_ENABLED", "true");
  vi.mocked(generateSummary).mockClear();
  for (const level of ["log", "warn"] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const queued = (t: Awaited<ReturnType<typeof setup>>["t"]) =>
  t.run(async (ctx) => {
    const jobs = await ctx.db.system.query("_scheduled_functions").collect();
    return jobs.filter((j) => j.name.includes("autoSummarize")).flatMap((j) => (j.args[0] as { videoIds: string[] }).videoIds);
  });

describe("getVerifiedChannelIds", () => {
  it("keeps the demo channels and those a checked account follows", async () => {
    const { t } = await setup();
    expect(new Set(await t.query(internal.creators.getVerifiedChannelIds))).toEqual(
      new Set([...DEMO_CHANNEL_IDS, "UC_checked"])
    );
  });

  it("reads every page of checked accounts", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      for (let i = 0; i < 250; i++) {
        const user = await ctx.runMutation(components.betterAuth.adapter.create, {
          input: {
            model: "user",
            data: { name: "x", email: `u${i}@example.com`, emailVerified: true, createdAt: 0, updatedAt: 0 },
          },
        });
        await ctx.db.insert("followedCreators", {
          userId: user._id, channelId: `UC_${i}`, channelName: "x", isPopular: false,
        });
      }
    });
    const ids = await t.query(internal.creators.getVerifiedChannelIds);
    expect(ids.filter((id) => /^UC_\d+$/.test(id))).toHaveLength(250);
  });

  it("one checked follower is enough", async () => {
    const { t, checked } = await setup();
    await t.run((ctx) =>
      ctx.db.insert("followedCreators", {
        userId: checked, channelId: "UC_unchecked", channelName: "x", isPopular: false,
      })
    );
    expect(await t.query(internal.creators.getVerifiedChannelIds)).toContain("UC_unchecked");
  });
});

describe("emailInToken", () => {
  it("reads the address, and matches nobody when the token is not one", () => {
    const token = `x.${btoa(JSON.stringify({ email: "Me@Example.com" }))}.x`;
    expect(emailInToken(token)).toBe("me@example.com");
    for (const bad of [undefined, "", "abc", "a.b.c"]) expect(emailInToken(bad)).toBeNull();
  });
});

describe("the crons", () => {
  it("fetchVideos stores every video, and summarizes only those of checked accounts", async () => {
    const { t } = await setup();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const channelId = new URL(url).searchParams.get("channel_id")!;
      return channelId.startsWith("UC_")
        && ["UC_checked", "UC_unchecked"].includes(channelId)
        ? new Response(feedOf(channelId))
        : new Response("", { status: 404 });
    }));

    await t.action(internal.cron.fetchVideos.run);

    const stored = await t.run((ctx) => ctx.db.query("videos").collect());
    expect(stored.map((v) => v.videoId).sort()).toEqual(["v_UC_checked", "v_UC_unchecked"]);
    expect(await queued(t)).toEqual(["v_UC_checked"]);
    // Neither does the search index, another paid service.
    const indexed = await t.run(async (ctx) => {
      const jobs = await ctx.db.system.query("_scheduled_functions").collect();
      return jobs.filter((j) => j.name.includes("indexVideos")).map((j) => (j.args[0] as { videoIds: string[] }).videoIds);
    });
    expect(indexed).toEqual([["v_UC_checked"]]);
  });

  it("retrySummarize leaves the others pending, however many they are", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      const video = (channelId: string, videoId: string, summarizeStatus: string) =>
        ctx.db.insert("videos", { channelId, videoId, title: videoId, summarizeStatus, summarizeAttempts: 0 });
      // More than one run takes, and older than the ones that count.
      for (let i = 0; i < 60; i++) await video("UC_unchecked", `u${i}`, i % 2 ? "pending" : "failed");
      await video("UC_checked", "stuck", "pending");
      await video("UC_checked", "failed", "failed");
    });
    vi.advanceTimersByTime(3 * HOUR);

    await t.action(internal.cron.retrySummarize.run);
    expect((await queued(t)).sort()).toEqual(["failed", "stuck"]);
  });

  it("retrySummarize never pays for the backlog of a channel that comes back after a long pause", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      for (const summarizeStatus of ["pending", "processing", "failed"]) {
        await ctx.db.insert("videos", {
          channelId: "UC_checked", videoId: `old-${summarizeStatus}`, title: "Old", summarizeStatus, summarizeAttempts: 0,
        });
      }
    });
    vi.advanceTimersByTime(8 * 24 * HOUR);
    await t.run((ctx) =>
      ctx.db.insert("videos", {
        channelId: "UC_checked", videoId: "recent", title: "Recent", summarizeStatus: "pending", summarizeAttempts: 0,
      })
    );
    vi.advanceTimersByTime(3 * HOUR);

    await t.action(internal.cron.retrySummarize.run);
    expect(await queued(t)).toEqual(["recent"]);
  });

  it.each(["checked", "unchecked"] as const)("dailyDigest for a %s account", async (who) => {
    const { t, ...ids } = await setup();
    vi.stubEnv("DIGEST_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "test");
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.stubEnv("CRON_SECRET", "test");
    const fetch = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await t.run(async (ctx) => {
      await ctx.db.insert("digestPreferences", {
        userId: ids[who], enabled: true, sendHour: new Date().getUTCHours(), timezone: "UTC", digestIncludeUntagged: true,
      });
      await ctx.db.insert("videos", {
        channelId: `UC_${who}`, videoId: "new", title: "New", publishedAt: new Date().toISOString(),
      });
      // Already summarized: enough for an email, without anything to pay.
      await ctx.db.insert("videos", {
        channelId: `UC_${who}`, videoId: "ready", title: "Ready", publishedAt: new Date().toISOString(),
      });
      await ctx.db.insert("summaryCache", {
        videoId: "ready", format: "combined", depth: "rapide", language: "auto", cachedAt: 0,
        summary: JSON.stringify({ content: "Body.", tldr: "Takeaway.", rawContent: "raw" }),
      });
    });

    await t.action(internal.cron.dailyDigest.run);

    expect(generateSummary).toHaveBeenCalledTimes(who === "checked" ? 1 : 0);
    // Its effect, not only the call: the summary is stored, or it is not.
    const stored = await t.run((ctx) => ctx.db.query("summaryCache").collect());
    expect(stored).toHaveLength(who === "checked" ? 2 : 1);
    // The email itself: anyone can sign up with someone else's address.
    expect(fetch).toHaveBeenCalledTimes(who === "checked" ? 1 : 0);
    expect(await t.run((ctx) => ctx.db.query("digestSentLog").collect())).toHaveLength(who === "checked" ? 1 : 0);
  });
});
