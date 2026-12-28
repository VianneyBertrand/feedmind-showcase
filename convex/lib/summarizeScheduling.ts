/**
 * Shared config + helpers for scheduling auto-summarize work in chunks.
 *
 * `autoSummarize.run` fetches each video's transcript SEQUENTIALLY before
 * submitting a single Anthropic Message Batch, so one invocation must stay
 * small to bound the action's wall-clock time (transcript fetch is network-
 * bound) and to avoid hammering the rate-limited transcript provider.
 *
 * Callers therefore split large sets into fixed-size chunks and schedule one
 * `autoSummarize.run` per chunk, staggered by an increasing delay. Staggering
 * spreads transcript fetches over time (provider rate limits) and keeps each
 * batch's submit -> poll -> resolve cycle (~91 min max) comfortably under the
 * 2h staleness threshold used by the pending-sweep safety net, so a video's
 * in-flight batch is never double-submitted.
 *
 * Pure module (no Node deps) — importable from both default and "use node"
 * runtime actions.
 */

/** Max videos per autoSummarize invocation / Anthropic batch. */
export const AUTOSUMMARIZE_CHUNK_SIZE = 10;

/** Delay added per successive chunk when scheduling. */
export const AUTOSUMMARIZE_STAGGER_MS = 90 * 1000;

/** Split an array of video IDs into fixed-size chunks. */
export function chunkVideoIds(
  ids: string[],
  size = AUTOSUMMARIZE_CHUNK_SIZE
): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}
