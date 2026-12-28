import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import betterAuthTest from "@convex-dev/better-auth/test";
import { components, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

/**
 * A model answer that is not a whole summary, on the two background paths: it
 * must never reach the cache, and the video must say why in the database.
 */

const modules = import.meta.glob("../../convex/**/*.ts");

// convex/auth.ts reads SITE_URL at module load.
process.env.SITE_URL = "http://localhost:3000";

const claude = vi.hoisted(() => ({ create: vi.fn(), retrieve: vi.fn(), results: vi.fn() }));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: claude.create,
      batches: { retrieve: claude.retrieve, results: claude.results },
    };
  },
}));

vi.mock("../../convex/lib/transcript", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../convex/lib/transcript")>()),
  fetchTranscript: vi.fn(async () => ({ fullText: "transcript text", language: "en", segments: [] })),
}));

const WHOLE = { stop_reason: "end_turn", content: [{ type: "text", text: "Body.\n\n---\nTakeaway." }] };
const CUT = { stop_reason: "max_tokens", content: [{ type: "text", text: "Half a summ" }] };
const REFUSED = { stop_reason: "refusal", content: [] };
const EMPTY = { stop_reason: "end_turn", content: [{ type: "thinking", thinking: "", signature: "s" }] };

type Test = ReturnType<typeof convexTest>;

async function seedVideos(t: Test, summarizeStatus: string, ...videoIds: string[]) {
  await t.run(async (ctx) => {
    for (const videoId of videoIds) {
      await ctx.db.insert("videos", {
        channelId: "UC_test",
        videoId,
        title: `Title ${videoId}`,
        publishedAt: new Date().toISOString(),
        summarizeStatus,
      });
    }
  });
}

/** What the database says of each video, and whether a summary is stored. */
async function outcome(t: Test) {
  return t.run(async (ctx) => {
    const cached = new Set((await ctx.db.query("summaryCache").collect()).map((row) => row.videoId));
    const videos = await ctx.db.query("videos").collect();
    return Object.fromEntries(
      videos.map((v) => [
        v.videoId,
        {
          status: v.summarizeStatus,
          error: v.summarizeError,
          attempts: v.summarizeAttempts ?? 0,
          cached: cached.has(v.videoId),
        },
      ])
    );
  });
}

const failed = (error: string) => ({ status: "failed", error, attempts: 1, cached: false });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cron/pollSummarizeBatch", () => {
  it("marks each unusable answer failed and still stores the others", async () => {
    const answers = { vid_cut: CUT, vid_refused: REFUSED, vid_empty: EMPTY, vid_whole: WHOLE };
    claude.retrieve.mockResolvedValue({ processing_status: "ended" });
    claude.results.mockResolvedValue(
      (async function* () {
        for (const [custom_id, message] of Object.entries(answers)) {
          yield { custom_id, result: { type: "succeeded", message } };
        }
      })()
    );
    const t = convexTest(schema, modules);
    await seedVideos(t, "processing", ...Object.keys(answers));

    await t.action(internal.cron.pollSummarizeBatch.run, {
      batchId: "msgbatch_1",
      videoIds: Object.keys(answers),
      attempt: 1,
    });

    expect(await outcome(t)).toEqual({
      vid_cut: failed("Summary not finished: max_tokens"),
      vid_refused: failed("Summary not finished: refusal"),
      vid_empty: failed("Summary empty"),
      vid_whole: { status: "done", error: undefined, attempts: 0, cached: true },
    });
  });
});

describe("cron/dailyDigest", () => {
  /** Two people follow the channel and get their email at this hour. */
  async function runDigest(t: Test) {
    // Gates of an in-memory database; the only network call is faked below.
    vi.stubEnv("CRONS_ENABLED", "true");
    vi.stubEnv("DIGEST_ENABLED", "true");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("CRON_SECRET", "test-secret");
    const send = vi.fn<(url: string, init: { body: string }) => Promise<Response>>(
      async () => new Response("{}")
    );
    vi.stubGlobal("fetch", send);
    claude.create.mockReset();
    claude.create.mockImplementation(async ({ messages }) =>
      messages[0].content.includes("Title vid_cut") ? CUT : WHOLE
    );

    betterAuthTest.register(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      for (const email of ["a@example.com", "b@example.com"]) {
        const user = await ctx.runMutation(components.betterAuth.adapter.create, {
          input: {
            model: "user",
            data: { name: "Test", email, emailVerified: true, createdAt: now, updatedAt: now },
          },
        });
        await ctx.db.insert("digestPreferences", {
          userId: user._id,
          enabled: true,
          sendHour: new Date().getUTCHours(),
          timezone: "UTC",
          digestIncludeUntagged: true,
        });
        await ctx.db.insert("followedCreators", {
          userId: user._id,
          channelId: "UC_test",
          channelName: "Creator",
          isPopular: false,
        });
      }
    });

    await t.action(internal.cron.dailyDigest.run, {});
    return send.mock.calls.map(([, init]) => JSON.parse(init.body).html as string);
  }

  it("leaves an unusable answer out of every email, paid and recorded once", async () => {
    const t = convexTest(schema, modules);
    await seedVideos(t, "pending", "vid_cut", "vid_whole");

    const emails = await runDigest(t);

    expect(emails).toHaveLength(2);
    for (const html of emails) {
      expect(html).toContain("Title vid_whole");
      expect(html).not.toContain("Title vid_cut");
    }
    expect(claude.create).toHaveBeenCalledTimes(2); // one per video, not per follower
    const videos = await outcome(t);
    expect(videos.vid_cut).toEqual(failed("Summary not finished: max_tokens"));
    expect(videos.vid_whole.cached).toBe(true);
  });

  it("leaves the status to a batch that is still running", async () => {
    const t = convexTest(schema, modules);
    await seedVideos(t, "processing", "vid_cut");
    await runDigest(t);
    expect((await outcome(t)).vid_cut).toMatchObject({ status: "processing", attempts: 0, cached: false });
  });

  it("no longer pays for a video that used up its attempts", async () => {
    const t = convexTest(schema, modules);
    await seedVideos(t, "failed", "vid_cut");
    await t.run(async (ctx) => {
      const video = await ctx.db.query("videos").first();
      await ctx.db.patch(video!._id, { summarizeAttempts: 3 });
    });
    await runDigest(t);
    expect(claude.create).not.toHaveBeenCalled();
  });
});
