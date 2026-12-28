import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { fetchTranscript } from "../../convex/lib/transcript";

const modules = import.meta.glob("../../convex/**/*.ts");

const batchesCreate = vi.hoisted(() => vi.fn());

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { batches: { create: batchesCreate } };
  },
}));

vi.mock("../../convex/lib/transcript", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../convex/lib/transcript")>()),
  fetchTranscript: vi.fn(async () => ({
    fullText: "transcript text",
    language: "en",
    segments: [],
  })),
}));

async function seedPendingVideo(t: ReturnType<typeof convexTest>, videoId: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("videos", {
      channelId: "UC_test",
      videoId,
      title: `Title ${videoId}`,
      summarizeStatus: "pending",
    });
  });
}

async function videoStatus(t: ReturnType<typeof convexTest>, videoId: string) {
  return t.run(async (ctx) => {
    const video = await ctx.db
      .query("videos")
      .withIndex("by_videoId", (q) => q.eq("videoId", videoId))
      .first();
    return {
      status: video?.summarizeStatus,
      attempts: video?.summarizeAttempts ?? 0,
      error: video?.summarizeError,
    };
  });
}

async function scheduledPollers(t: ReturnType<typeof convexTest>) {
  return t.run(async (ctx) => {
    const jobs = await ctx.db.system.query("_scheduled_functions").collect();
    return jobs.filter((j) => j.name.includes("pollSummarizeBatch"));
  });
}

describe("cron/autoSummarize — submit vs. bookkeeping", () => {
  beforeEach(() => {
    // The poller is scheduled 60 s out; fake timers keep it from firing.
    vi.useFakeTimers();
    batchesCreate.mockReset();
    process.env.ANTHROPIC_API_KEY = "test-key";
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("a submitted batch schedules its poller and marks the videos processing", async () => {
    batchesCreate.mockResolvedValue({ id: "msgbatch_1" });
    const t = convexTest(schema, modules);
    await seedPendingVideo(t, "vid00000001");

    await t.action(internal.cron.autoSummarize.run, {
      videoIds: ["vid00000001"],
      titles: { vid00000001: "Title" },
    });

    expect(batchesCreate).toHaveBeenCalledTimes(1);
    const pollers = await scheduledPollers(t);
    expect(pollers).toHaveLength(1);
    expect(pollers[0].args[0]).toMatchObject({
      batchId: "msgbatch_1",
      videoIds: ["vid00000001"],
      attempt: 1,
    });
    expect((await videoStatus(t, "vid00000001")).status).toBe("processing");
  });

  it("a failed submit marks the videos failed and schedules no poller", async () => {
    batchesCreate.mockRejectedValue(new Error("overloaded"));
    const t = convexTest(schema, modules);
    await seedPendingVideo(t, "vid00000002");

    await t.action(internal.cron.autoSummarize.run, {
      videoIds: ["vid00000002"],
      titles: { vid00000002: "Title" },
    });

    expect(await scheduledPollers(t)).toHaveLength(0);
    expect(await videoStatus(t, "vid00000002")).toEqual({
      status: "failed",
      attempts: 0, // an outage is not the video's fault
      error: "overloaded",
    });
  });

  it("a video is still retried after an outage longer than three attempts", async () => {
    batchesCreate.mockRejectedValue(
      new Error("400 Your credit balance is too low to access the Anthropic API.")
    );
    const t = convexTest(schema, modules);
    await seedPendingVideo(t, "vid00000003");

    for (let i = 0; i < 5; i++) {
      await t.action(internal.cron.autoSummarize.run, {
        videoIds: ["vid00000003"],
        titles: { vid00000003: "Title" },
      });
    }

    const retryable = await t.query(internal.videos.getFailedVideos, {
      maxAttempts: 3,
      limit: 10,
      channelIds: ["UC_test"],
    });
    expect(retryable.map((v) => v.videoId)).toEqual(["vid00000003"]);
  });

  it("a transcript that cannot be fetched uses up an attempt", async () => {
    vi.mocked(fetchTranscript).mockRejectedValueOnce(new Error("Supadata API returned 400"));
    const t = convexTest(schema, modules);
    await seedPendingVideo(t, "vid00000004");

    await t.action(internal.cron.autoSummarize.run, {
      videoIds: ["vid00000004"],
      titles: { vid00000004: "Title" },
    });

    expect(batchesCreate).not.toHaveBeenCalled();
    expect((await videoStatus(t, "vid00000004")).attempts).toBe(1);
  });
});
