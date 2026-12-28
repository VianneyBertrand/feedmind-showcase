import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import betterAuthTest from "@convex-dev/better-auth/test";
import { api, internal } from "../../convex/_generated/api";
import {
  MAX_BACKUP_READS_PER_RUN,
  MAX_BACKUP_READS_PER_USER,
  readChannelVideos,
} from "../../convex/lib/channelVideos";
import { DEMO_CHANNEL_IDS } from "../../convex/lib/demoChannels";
import schema from "../../convex/schema";

/** YouTube's RSS feeds go down for hours: its official API takes over. */

const modules = import.meta.glob("../../convex/**/*.ts");
process.env.SITE_URL = "http://localhost:3000"; // read by convex/auth.ts at load

const CHANNEL = DEMO_CHANNEL_IDS[0];

const VIDEOS = [
  { id: "live", title: "Live & direct", at: "2026-12-26T18:00:00" },
  { id: "short", title: "A Short", at: "2026-12-25T09:30:00" },
  { id: "long", title: "A long video", at: "2026-12-20T12:00:00" },
];

const rssOk = () =>
  new Response(
    `<?xml version="1.0"?><feed>${VIDEOS.map(
      (v) => `<entry><yt:videoId>${v.id}</yt:videoId><title>${v.title.replace("&", "&amp;")}</title>
        <published>${v.at}+00:00</published></entry>`
    ).join("")}</feed>`
  );

const apiItem = (id: string, title: string, at?: string, privacyStatus = "public") => ({
  // The date of the line in the playlist, not of the video: must not be used.
  snippet: { title, publishedAt: "2020-01-01T00:00:00Z" },
  contentDetails: { videoId: id, videoPublishedAt: at },
  status: { privacyStatus },
});

const apiOk = () =>
  Response.json({
    items: [
      apiItem("gone", "Deleted video", undefined, "privacyStatusUnspecified"),
      apiItem("hidden", "Private video", undefined, "private"),
      // Out of order on purpose.
      ...[...VIDEOS].reverse().map((v) => apiItem(v.id, v.title, `${v.at}Z`)),
    ],
  });

const quotaUsedUp = () =>
  Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 });
const down = () => new Response("", { status: 503 });

const madeUpId = (i: number) => `UC${String(i).padStart(22, "0")}`;

/** Fakes both sources, and returns the calls made to the API. */
function youtube(rss: (channelId: string) => Response, backup: () => Response) {
  const apiCalls: { url: URL; headers: Headers }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      if (url.hostname === "www.youtube.com") return rss(url.searchParams.get("channel_id")!);
      apiCalls.push({ url, headers: new Headers(init?.headers) });
      return backup();
    })
  );
  return apiCalls;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("CRONS_ENABLED", "true");
  vi.stubEnv("YOUTUBE_API_KEY", "test-key");
  for (const level of ["log", "warn"] as const) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("readChannelVideos", () => {
  const allow = () => {};

  it("gives the same videos from both sources", async () => {
    const apiCalls = youtube(rssOk, apiOk);
    const rss = await readChannelVideos(CHANNEL, allow);
    expect(apiCalls).toHaveLength(0);

    youtube(down, apiOk);
    const backup = await readChannelVideos(CHANNEL, allow);

    expect(rss.source).toBe("rss");
    expect(backup.source).toBe("api");
    expect(rss.videos.map((v) => v.videoId)).toEqual(["live", "short", "long"]);
    expect(backup.videos).toEqual(rss.videos);
  });

  it("asks for the uploads of the channel, with the key out of the address", async () => {
    const [call] = await (async () => {
      const calls = youtube(down, apiOk);
      await readChannelVideos(CHANNEL, allow);
      return calls;
    })();
    expect(call.url.searchParams.get("playlistId")).toBe(`UU${CHANNEL.slice(2)}`);
    expect(call.url.searchParams.get("maxResults")).toBe("15");
    expect(call.url.href).not.toContain("test-key");
    expect(call.headers.get("X-Goog-Api-Key")).toBe("test-key");
  });

  it("does not take an error page for a channel with no video", async () => {
    youtube(() => new Response("<html>Sorry</html>"), apiOk);
    expect((await readChannelVideos(CHANNEL, allow)).source).toBe("api");
  });

  it("does not use the backup for a feed that works and is empty", async () => {
    const apiCalls = youtube(() => new Response("<feed></feed>"), apiOk);
    expect(await readChannelVideos(CHANNEL, allow)).toEqual({ videos: [], source: "rss" });
    expect(apiCalls).toHaveLength(0);
  });

  it("spends no backup read on something that is not a channel id", async () => {
    const apiCalls = youtube(down, apiOk);
    const beforeBackup = vi.fn();
    // The second would name the playlist of long videos of another channel.
    for (const id of ["$x", `UCLF${CHANNEL.slice(2)}`, "UC"]) {
      await expect(readChannelVideos(id, beforeBackup)).rejects.toThrow("not a channel id");
    }
    expect(beforeBackup).not.toHaveBeenCalled();
    expect(apiCalls).toHaveLength(0);
  });

  it("gives both reasons when both fail", async () => {
    youtube(down, quotaUsedUp);
    await expect(readChannelVideos(CHANNEL, allow)).rejects.toThrow(
      "RSS: HTTP 503; API: HTTP 403 quotaExceeded"
    );
    vi.stubEnv("YOUTUBE_API_KEY", "");
    await expect(readChannelVideos(CHANNEL, allow)).rejects.toThrow("YOUTUBE_API_KEY not configured");
  });
});

describe("the fetch cron", () => {
  function setup() {
    const t = convexTest(schema, modules);
    betterAuthTest.register(t);
    return {
      t,
      checkOf: (channelId: string) =>
        t.run((ctx) =>
          ctx.db.query("channelChecks").withIndex("by_channelId", (q) => q.eq("channelId", channelId)).first()
        ),
      videoCount: async () => (await t.run((ctx) => ctx.db.query("videos").collect())).length,
    };
  }

  it("stores videos from the backup, and says where they came from", async () => {
    const { t, checkOf, videoCount } = setup();
    youtube(down, apiOk);
    await t.action(internal.cron.fetchVideos.run);
    expect(await videoCount()).toBe(VIDEOS.length);
    const check = await checkOf(CHANNEL);
    expect(check).toMatchObject({ source: "api", lastSuccessAt: check!.checkedAt });
    expect(check!.error).toBeUndefined();
  });

  it("writes a failure of both sources, fails the run, then recovers", async () => {
    const { t, checkOf, videoCount } = setup();
    youtube(rssOk, apiOk);
    await t.action(internal.cron.fetchVideos.run);
    const before = (await checkOf(CHANNEL))!;

    vi.setSystemTime(Date.now() + 30 * 60 * 1000);
    youtube(down, quotaUsedUp);
    await expect(t.action(internal.cron.fetchVideos.run)).rejects.toThrow("None of the");
    const failed = (await checkOf(CHANNEL))!;
    expect(failed.error).toBe("RSS: HTTP 503; API: HTTP 403 quotaExceeded");
    expect(failed.source).toBeUndefined();
    expect(failed.lastSuccessAt).toBe(before.lastSuccessAt);
    expect(failed.checkedAt).toBeGreaterThan(before.checkedAt);

    youtube(rssOk, apiOk);
    await t.action(internal.cron.fetchVideos.run);
    expect((await checkOf(CHANNEL))!.error).toBeUndefined();
    expect(await videoCount()).toBe(VIDEOS.length);
  });

  it("one unreadable channel does not stop the others", async () => {
    const { t, checkOf, videoCount } = setup();
    youtube((id) => (id === CHANNEL ? down() : rssOk()), quotaUsedUp);
    await t.action(internal.cron.fetchVideos.run);
    expect((await checkOf(CHANNEL))!.error).toContain("503");
    expect((await checkOf(DEMO_CHANNEL_IDS[1]))!.source).toBe("rss");
    expect(await videoCount()).toBe(VIDEOS.length);
  });

  it("survives an odd channel id, and forgets it once nobody follows it", async () => {
    const { t, checkOf } = setup();
    const follow = await t.run((ctx) =>
      ctx.db.insert("followedCreators", { userId: "u", channelId: "$é", channelName: "x", isPopular: false })
    );
    youtube((id) => (id === "$é" ? down() : rssOk()), apiOk);
    await t.action(internal.cron.fetchVideos.run);
    await t.action(internal.cron.fetchVideos.run);
    expect((await checkOf("$é"))!.error).toContain("not a channel id");
    expect((await checkOf(CHANNEL))!.source).toBe("rss");

    await t.run((ctx) => ctx.db.delete(follow));
    await t.action(internal.cron.fetchVideos.run);
    expect(await checkOf("$é")).toBeNull();
  });

  it("keeps to its limit, and starts the next run with the channels left out", async () => {
    const { t } = setup();
    const extra = 10;
    await t.run(async (ctx) => {
      for (let i = 0; i < MAX_BACKUP_READS_PER_RUN + extra - DEMO_CHANNEL_IDS.length; i++) {
        await ctx.db.insert("followedCreators", {
          userId: "u", channelId: madeUpId(i), channelName: "x", isPopular: false,
        });
      }
    });
    // Channels that never answer must not keep their turn either.
    const apiCalls = youtube(down, () => new Response("", { status: 404 }));
    await expect(t.action(internal.cron.fetchVideos.run)).rejects.toThrow("None of the");
    expect(apiCalls).toHaveLength(MAX_BACKUP_READS_PER_RUN);

    const leftOut = await t.run(async (ctx) =>
      (await ctx.db.query("channelChecks").collect()).filter((c) => c.error!.includes("limit reached")).map((c) => c.channelId)
    );
    expect(leftOut).toHaveLength(extra);

    vi.setSystemTime(Date.now() + 30 * 60 * 1000);
    apiCalls.length = 0;
    await expect(t.action(internal.cron.fetchVideos.run)).rejects.toThrow("None of the");
    const first = apiCalls.slice(0, extra).map((c) => c.url.searchParams.get("playlistId")!.replace(/^UU/, "UC"));
    expect(first.sort()).toEqual(leftOut.sort());
  });
});

describe("a newly followed channel", () => {
  it("shows its two latest videos during an outage, with a daily limit per account", async () => {
    const t = convexTest(schema, modules);
    betterAuthTest.register(t);
    const me = t.withIdentity({ subject: "u1" });
    const apiCalls = youtube(down, apiOk);

    expect(await me.action(api.creators.fetchNewCreatorVideos, { channelId: CHANNEL })).toEqual({ inserted: 2 });
    const stored = await t.run((ctx) => ctx.db.query("videos").collect());
    expect(stored.map((v) => v.videoId).sort()).toEqual(["live", "short"]);

    for (let i = 0; i < MAX_BACKUP_READS_PER_USER + 5; i++) {
      await me.action(api.creators.fetchNewCreatorVideos, { channelId: CHANNEL });
    }
    expect(apiCalls).toHaveLength(MAX_BACKUP_READS_PER_USER);
  });
});
