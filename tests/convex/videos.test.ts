import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

describe("videos.insertBatch", () => {
  it("inserts new videos with pending summarize status", async () => {
    const t = convexTest(schema, modules);

    const newIds = await t.mutation(internal.videos.insertBatch, {
      videos: [
        { channelId: "ch-1", videoId: "v1", title: "Video 1" },
        { channelId: "ch-1", videoId: "v2", title: "Video 2" },
      ],
    });

    expect(newIds).toEqual(["v1", "v2"]);

    // Verify summarize status
    const v1 = await t.run(async (ctx) => {
      return ctx.db
        .query("videos")
        .withIndex("by_videoId", (q) => q.eq("videoId", "v1"))
        .first();
    });

    expect(v1?.summarizeStatus).toBe("pending");
    expect(v1?.summarizeAttempts).toBe(0);
  });

  it("updates existing videos without resetting summarize status", async () => {
    const t = convexTest(schema, modules);

    // Insert
    await t.mutation(internal.videos.insertBatch, {
      videos: [{ channelId: "ch-1", videoId: "v1", title: "Original" }],
    });

    // Mark as done
    await t.mutation(internal.videos.updateSummarizeStatus, {
      videoId: "v1",
      status: "done",
    });

    // Upsert with new title
    const newIds = await t.mutation(internal.videos.insertBatch, {
      videos: [{ channelId: "ch-1", videoId: "v1", title: "Updated" }],
    });

    expect(newIds).toEqual([]); // Not new

    const v1 = await t.run(async (ctx) => {
      return ctx.db
        .query("videos")
        .withIndex("by_videoId", (q) => q.eq("videoId", "v1"))
        .first();
    });

    expect(v1?.title).toBe("Updated");
    expect(v1?.summarizeStatus).toBe("done"); // Not reset
  });
});

describe("videos.updateSummarizeStatus", () => {
  it("increments attempts on failure", async () => {
    const t = convexTest(schema, modules);

    await t.mutation(internal.videos.insertBatch, {
      videos: [{ channelId: "ch-1", videoId: "v1", title: "Test" }],
    });

    // First failure
    await t.mutation(internal.videos.updateSummarizeStatus, {
      videoId: "v1",
      status: "failed",
      error: "transcript unavailable",
    });

    let v1 = await t.run(async (ctx) => {
      return ctx.db.query("videos").withIndex("by_videoId", (q) => q.eq("videoId", "v1")).first();
    });

    expect(v1?.summarizeStatus).toBe("failed");
    expect(v1?.summarizeError).toBe("transcript unavailable");
    expect(v1?.summarizeAttempts).toBe(1);

    // Second failure
    await t.mutation(internal.videos.updateSummarizeStatus, {
      videoId: "v1",
      status: "failed",
      error: "timeout",
    });

    v1 = await t.run(async (ctx) => {
      return ctx.db.query("videos").withIndex("by_videoId", (q) => q.eq("videoId", "v1")).first();
    });

    expect(v1?.summarizeAttempts).toBe(2);
  });

  it("does not increment attempts on success", async () => {
    const t = convexTest(schema, modules);

    await t.mutation(internal.videos.insertBatch, {
      videos: [{ channelId: "ch-1", videoId: "v1", title: "Test" }],
    });

    await t.mutation(internal.videos.updateSummarizeStatus, {
      videoId: "v1",
      status: "done",
    });

    const v1 = await t.run(async (ctx) => {
      return ctx.db.query("videos").withIndex("by_videoId", (q) => q.eq("videoId", "v1")).first();
    });

    expect(v1?.summarizeStatus).toBe("done");
    expect(v1?.summarizeAttempts).toBe(0);
  });
});

describe("videos.getFailedVideos", () => {
  it("returns only failed videos under max attempts", async () => {
    const t = convexTest(schema, modules);

    // Insert 3 videos with different statuses
    await t.run(async (ctx) => {
      await ctx.db.insert("videos", {
        channelId: "ch-1", videoId: "v-done", title: "Done",
        summarizeStatus: "done", summarizeAttempts: 0,
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1", videoId: "v-fail1", title: "Failed 1x",
        summarizeStatus: "failed", summarizeAttempts: 1, summarizeError: "err",
      });
      await ctx.db.insert("videos", {
        channelId: "ch-1", videoId: "v-fail3", title: "Failed 3x",
        summarizeStatus: "failed", summarizeAttempts: 3, summarizeError: "err",
      });
    });

    const failed = await t.query(internal.videos.getFailedVideos, {
      maxAttempts: 3,
      limit: 10,
      channelIds: ["ch-1"],
    });

    expect(failed).toHaveLength(1);
    expect(failed[0].videoId).toBe("v-fail1");
  });

  it("leaves out a failure older than a week", async () => {
    vi.useFakeTimers();
    try {
      const t = convexTest(schema, modules);
      const fail = (videoId: string) =>
        t.run((ctx) =>
          ctx.db.insert("videos", {
            channelId: "ch-1", videoId, title: videoId, summarizeStatus: "failed", summarizeAttempts: 1,
          })
        );
      const DAY = 24 * 60 * 60 * 1000;
      vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
      await fail("v-old");
      vi.setSystemTime(Date.now() + 5 * DAY);
      await fail("v-recent");
      vi.setSystemTime(Date.now() + 3 * DAY);

      const failed = await t.query(internal.videos.getFailedVideos, {
        maxAttempts: 3, limit: 10, channelIds: ["ch-1"],
      });
      expect(failed.map((v) => v.videoId)).toEqual(["v-recent"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
