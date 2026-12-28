"use node";

import Anthropic from "@anthropic-ai/sdk";
import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import { readSummary, type ParsedSummary } from "../lib/summarize";
import { batchFailureCounts } from "../lib/summarizeFailure";
import { nextPollDelayMs, MAX_POLL_ATTEMPTS } from "../lib/pollSchedule";

/**
 * Polls an Anthropic Message Batch submitted by autoSummarize until it ends,
 * then writes each summary to the cache. Results arrive in any order —
 * matched by custom_id (= videoId), never by position.
 *
 * Not a cron: scheduled via ctx.scheduler.runAfter, reschedules itself
 * while the batch is still processing.
 */
export const run = internalAction({
  args: {
    batchId: v.string(),
    /** The videos submitted in this batch — used to mark them failed on timeout. */
    videoIds: v.array(v.string()),
    attempt: v.number(),
  },
  handler: async (ctx, { batchId, videoIds, attempt }) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.warn("[poll-batch] ANTHROPIC_API_KEY not configured, skipping.");
      return;
    }

    const client = new Anthropic({ apiKey });
    const batch = await client.messages.batches.retrieve(batchId);

    if (batch.processing_status !== "ended") {
      if (attempt >= MAX_POLL_ATTEMPTS) {
        console.warn(
          `[poll-batch] ${batchId} still ${batch.processing_status} after ${attempt} polls, giving up.`
        );
        try {
          await client.messages.batches.cancel(batchId);
        } catch (err) {
          // Usually "already ended or canceled": nothing to do. Logged because
          // any other cause leaves a paid batch running that nobody will read.
          console.warn(
            `[poll-batch] cancel ${batchId} failed:`,
            err instanceof Error ? err.message : err
          );
        }
        for (const videoId of videoIds) {
          await ctx.runMutation(internal.videos.updateSummarizeStatus, {
            videoId,
            status: "failed",
            error: "batch timeout",
          });
        }
        return;
      }

      await ctx.scheduler.runAfter(
        nextPollDelayMs(attempt),
        internal.cron.pollSummarizeBatch.run,
        { batchId, videoIds, attempt: attempt + 1 }
      );
      return;
    }

    let summarized = 0;
    let failed = 0;
    const summarizedIds: string[] = [];

    for await (const result of await client.messages.batches.results(batchId)) {
      const videoId = result.custom_id;

      if (result.result.type === "succeeded") {
        let parsed: ParsedSummary;
        try {
          parsed = readSummary(result.result.message);
        } catch (err) {
          // Counts as an attempt: it was paid, and may well happen again.
          const errorMsg = err instanceof Error ? err.message : "unknown";
          console.warn(`[poll-batch] ${videoId}: ${errorMsg}`);
          await ctx.runMutation(internal.videos.updateSummarizeStatus, {
            videoId,
            status: "failed",
            error: errorMsg,
          });
          failed++;
          continue;
        }

        await ctx.runMutation(
          internal.cache.summaries.setInternal,
          {
            videoId,
            depth: "rapide",
            language: "auto",
            summary: JSON.stringify(parsed),
          }
        );

        await ctx.runMutation(internal.videos.updateSummarizeStatus, {
          videoId,
          status: "done",
        });

        summarized++;
        summarizedIds.push(videoId);
      } else {
        const errorMsg =
          result.result.type === "errored"
            ? JSON.stringify(result.result.error).slice(0, 500)
            : result.result.type; // "canceled" | "expired"
        console.warn(`[poll-batch] ${videoId}: ${errorMsg}`);

        await ctx.runMutation(internal.videos.updateSummarizeStatus, {
          videoId,
          status: "failed",
          error: errorMsg,
          countsAsAttempt: batchFailureCounts(result.result),
        });

        failed++;
      }
    }

    if (summarizedIds.length > 0) {
      await ctx.scheduler.runAfter(0, internal.embeddings.indexVideos, {
        videoIds: summarizedIds,
        source: "summary",
      });
    }

    console.log(
      `[poll-batch] ${batchId} ended. Summarized: ${summarized}, Failed: ${failed}`
    );
  },
});
