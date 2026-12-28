import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  MAX_BACKUP_READS_PER_RUN,
  readChannelVideos,
  type VideoSource,
} from "../lib/channelVideos";
import {
  chunkVideoIds,
  AUTOSUMMARIZE_STAGGER_MS,
} from "../lib/summarizeScheduling";
import { skipCron } from "../lib/cronGuard";

const CHANNELS_AT_ONCE = 10;

/**
 * Fetch new videos for all followed channels.
 * Runs every 30 minutes via cron.
 *
 * Pattern: internalAction (external HTTP calls to YouTube)
 * → calls internalQuery to get channel IDs
 * → reads each channel (lib/channelVideos.ts: RSS, then the official API)
 * → calls internalMutation to insert new videos, and to note how it went
 *   (`channelChecks`)
 */
export const run = internalAction({
  handler: async (ctx) => {
    if (skipCron("fetch-videos")) return;

    // 1. Get all unique channel IDs across all users
    const followed: string[] = await ctx.runQuery(
      internal.creators.getAllChannelIds
    );
    const channelIds: string[] = await ctx.runMutation(
      internal.channelChecks.startRun,
      { channelIds: followed }
    );

    if (channelIds.length === 0) {
      console.log("[fetch-videos] No channels to fetch.");
      return;
    }

    console.log(`[fetch-videos] Checking ${channelIds.length} channels`);

    const verifiedChannels = new Set(
      await ctx.runQuery(internal.creators.getVerifiedChannelIds)
    );

    const errors: string[] = [];
    const allNewVideoIds: string[] = [];
    const toSummarize: string[] = [];
    const allTitles: Record<string, string> = {};

    // 2. Read each channel, from its RSS feed or from YouTube's API
    let backupReads = 0;

    const checkChannel = async (channelId: string) => {
      let source: VideoSource | undefined;
      let error: string | undefined;
      let usedBackup = false;
      try {
        const read = await readChannelVideos(channelId, () => {
          if (backupReads >= MAX_BACKUP_READS_PER_RUN) {
            throw new Error("backup limit reached for this run");
          }
          backupReads++;
          usedBackup = true;
        });
        if (read.videos.length > 0) {
          const newVideoIds = await ctx.runMutation(
            internal.videos.insertBatch,
            { videos: read.videos }
          );
          allNewVideoIds.push(...newVideoIds);
          if (verifiedChannels.has(channelId)) toSummarize.push(...newVideoIds);
          for (const v of read.videos) {
            if (newVideoIds.includes(v.videoId)) {
              allTitles[v.videoId] = v.title;
            }
          }
        }
        source = read.source;
      } catch (err) {
        error = err instanceof Error ? err.message : "unknown";
        errors.push(`${channelId}: ${error}`);
      }
      try {
        await ctx.runMutation(internal.channelChecks.record, { channelId, source, error, usedBackup });
      } catch (err) {
        // Must not hold back the other channels, nor the summaries below.
        console.error(
          `[fetch-videos] could not note the check of ${channelId}:`,
          err instanceof Error ? err.message : err
        );
      }
    };

    // Several at a time: a source that hangs takes 10 s per channel, and Convex
    // stops an action after 10 minutes, before it schedules the summaries.
    for (let i = 0; i < channelIds.length; i += CHANNELS_AT_ONCE) {
      await Promise.all(channelIds.slice(i, i + CHANNELS_AT_ONCE).map(checkChannel));
    }

    console.log(
      `[fetch-videos] Done. Channels: ${channelIds.length}, Backup reads: ${backupReads}, New videos: ${allNewVideoIds.length}, Errors: ${errors.length}`
    );

    if (errors.length > 0) {
      console.warn("[fetch-videos] Errors:", errors.slice(0, 10));
    }

    // Neither source gives a length. Scheduled apart: without it the tiles only
    // lose their time bar, so it must not hold back the summaries below.
    await ctx.scheduler.runAfter(0, internal.videos.fillDurations, {});

    // 3. Auto-résumer TOUTES les nouvelles vidéos (chunkées + échelonnées),
    // sauf celles des chaînes que seuls des comptes à l'email non vérifié suivent.
    // Avant : .slice(0, 10) laissait le reste "pending" pour toujours (le cron
    // retry ne ramasse que les "failed"). On planifie désormais chaque chunk.
    if (toSummarize.length > 0) {
      const chunks = chunkVideoIds(toSummarize);
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const chunkTitles: Record<string, string> = {};
        for (const id of chunk) chunkTitles[id] = allTitles[id] ?? "";
        await ctx.scheduler.runAfter(
          i * AUTOSUMMARIZE_STAGGER_MS,
          internal.cron.autoSummarize.run,
          { videoIds: chunk, titles: chunkTitles }
        );
      }
      console.log(
        `[fetch-videos] Scheduled auto-summarize for ${toSummarize.length} of ${allNewVideoIds.length} new videos across ${chunks.length} staggered batch(es)`
      );

      // Title-only vector so a brand-new video is searchable immediately,
      // before its summary exists. Overwritten with source "summary" by
      // pollSummarizeBatch once the batch resolves.
      await ctx.scheduler.runAfter(0, internal.embeddings.indexVideos, {
        videoIds: toSummarize,
        source: "title",
      });
    }

    // Last, so that it holds back nothing above. Convex then shows the run as
    // failed instead of a success that found no video.
    if (errors.length === channelIds.length) {
      throw new Error(
        `[fetch-videos] None of the ${channelIds.length} channels could be read. First: ${errors[0]}`
      );
    }
  },
});
