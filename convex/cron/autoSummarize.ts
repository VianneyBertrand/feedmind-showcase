"use node";

import Anthropic from "@anthropic-ai/sdk";
import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import { buildSummaryRequest } from "../lib/summarize";
import { fetchTranscript } from "../lib/transcript";

const MAX_VIDEOS = 10;
const FIRST_POLL_DELAY_MS = 60 * 1000;

export const run = internalAction({
  args: {
    videoIds: v.array(v.string()),
    titles: v.record(v.string(), v.string()),
  },
  handler: async (ctx, { videoIds, titles }) => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      console.warn("[auto-summarize] ANTHROPIC_API_KEY not configured, skipping.");
      return;
    }

    console.log(
      `[auto-summarize] Starting. ${videoIds.length} video(s) queued (Batch API)`
    );

    const batch = videoIds.slice(0, MAX_VIDEOS);
    let skipped = 0;
    let errors = 0;
    // custom_id = YouTube videoId (11 chars, [A-Za-z0-9_-] — valid batch custom_id)
    const requests: Array<{
      custom_id: string;
      params: Anthropic.MessageCreateParamsNonStreaming;
    }> = [];

    for (const videoId of batch) {
      const title = titles[videoId] ?? "";
      try {
        // Check if already cached
        const cached = await ctx.runQuery(
          internal.cache.summaries.getByVideoIdInternal,
          { videoId, depth: "rapide" }
        );

        if (cached) {
          skipped++;
          // Mark as done if it was pending
          await ctx.runMutation(internal.videos.updateSummarizeStatus, {
            videoId,
            status: "done",
          });
          continue;
        }

        console.log(`[auto-summarize] Preparing ${videoId} ("${title}")`);

        // Get transcript: check cache first, then fetch from YouTube
        let transcriptText: string;
        const cachedTranscript = await ctx.runQuery(
          internal.cache.transcripts.getInternal,
          { videoId }
        );

        if (cachedTranscript) {
          const parsed = JSON.parse(cachedTranscript.transcript);
          transcriptText = parsed.fullText ?? parsed.text ?? cachedTranscript.transcript;
        } else {
          console.log(`[auto-summarize] Fetching transcript for ${videoId}`);
          const transcript = await fetchTranscript(videoId);
          transcriptText = transcript.fullText;

          // Cache the transcript for future use
          try {
            await ctx.runMutation(
              internal.cache.transcripts.setInternal,
              {
                videoId,
                transcript: JSON.stringify(transcript),
                language: transcript.language,
              }
            );
          } catch (err) {
            // Non-fatal, but the next run will pay for this transcript again.
            console.warn(
              `[auto-summarize] transcript cache write failed for ${videoId}:`,
              err instanceof Error ? err.message : err
            );
          }
        }

        requests.push({
          custom_id: videoId,
          params: buildSummaryRequest(title, transcriptText),
        });
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "unknown";
        console.warn(
          `[auto-summarize] ${videoId} ("${title}"): ${errorMsg}`
        );
        errors++;

        // Mark as failed
        await ctx.runMutation(internal.videos.updateSummarizeStatus, {
          videoId,
          status: "failed",
          error: errorMsg,
        });
      }
    }

    if (requests.length === 0) {
      console.log(
        `[auto-summarize] Done. Submitted: 0, Skipped (cached): ${skipped}, Errors: ${errors}`
      );
      return;
    }

    // Only the submit itself may mark these videos "failed". The bookkeeping
    // that follows used to sit in the same try: if it threw AFTER the batch
    // was created, every video was marked failed with "batch submit failed"
    // while a paid batch was running, no poller was scheduled to collect it,
    // and the retry cron submitted (and paid for) the same videos again.
    let batchId: string;
    try {
      const client = new Anthropic({ apiKey });
      const messageBatch = await client.messages.batches.create({ requests });
      batchId = messageBatch.id;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "unknown";
      console.warn(`[auto-summarize] Batch submit failed: ${errorMsg}`);

      for (const { custom_id: videoId } of requests) {
        await ctx.runMutation(internal.videos.updateSummarizeStatus, {
          videoId,
          status: "failed",
          error: errorMsg,
          // No credit, rate limit, outage: never the fault of these videos.
          countsAsAttempt: false,
        });
      }
      return;
    }

    console.log(
      `[auto-summarize] Batch ${batchId} submitted (${requests.length} request(s)), Skipped (cached): ${skipped}, Errors: ${errors}`
    );

    // The poller first: it is what collects the paid results, so it must be
    // scheduled even if a status update below fails. If scheduling itself
    // throws, the action fails loudly with the batch id in the log; the videos
    // keep their current status and `retrySummarize`'s stale sweep picks them
    // up later.
    await ctx.scheduler.runAfter(
      FIRST_POLL_DELAY_MS,
      internal.cron.pollSummarizeBatch.run,
      {
        batchId,
        videoIds: requests.map((r) => r.custom_id),
        attempt: 1,
      }
    );

    // Mark batched videos "processing" so the pending-sweep safety net
    // (retrySummarize) can tell a genuinely-stuck "pending" video (never
    // scheduled) from one whose batch is in flight, and never double-submit
    // an in-flight video. pollSummarizeBatch flips these to done/failed.
    // One failed update must not stop the others, nor be read as a failed
    // submit.
    for (const req of requests) {
      try {
        await ctx.runMutation(internal.videos.updateSummarizeStatus, {
          videoId: req.custom_id,
          status: "processing",
        });
      } catch (err) {
        console.error(
          `[auto-summarize] could not mark ${req.custom_id} "processing" (batch ${batchId} is running):`,
          err instanceof Error ? err.message : err
        );
      }
    }
  },
});
