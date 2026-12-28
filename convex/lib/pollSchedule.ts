/**
 * When to wake up and re-check an in-flight Anthropic Message Batch.
 *
 * Each wake-up is a `"use node"` action that cold-starts and holds an HTTPS
 * call to Anthropic, so the schedule is billed in Convex action compute, not
 * just function calls. A fixed 2-minute interval sustained for 90 minutes cost
 * 45 invocations per batch — for a job whose result is a feed tile that nobody
 * is waiting on in real time.
 *
 * Exponential with a ceiling: 2, 4, 8, then 10 minutes. Batches usually finish
 * well under an hour, so the early polls stay tight where they pay off and the
 * long tail stops burning invocations.
 *
 * | attempt | delay | fires at |
 * |---|---|---|
 * | 1 | 2 min | t+1 min (autoSummarize schedules the first at 60s) |
 * | 2 | 4 min | t+3 |
 * | 3 | 8 min | t+7 |
 * | 4 | 10 min | t+15 |
 * | 5…12 | 10 min | t+25 … t+95 |
 *
 * 12 invocations covering ~95 min, against 45 covering ~91 min — the same
 * ceiling for 73% fewer wake-ups. The cost is detection latency: a batch that
 * finishes at t+26 is noticed at t+35 instead of t+27. That is inside the noise
 * of a pipeline whose upstream cron runs every 30 minutes.
 *
 * Pure so the schedule is testable without waiting 95 minutes for it.
 */

const MINUTE_MS = 60 * 1000;

/** Never wait longer than this between two checks. */
export const MAX_POLL_INTERVAL_MS = 10 * MINUTE_MS;

/**
 * Give up after this many checks and cancel the batch — retry-summarize
 * re-submits the videos (attempts < 3). Sized so the total window stays above
 * the previous ~91 min ceiling; `retrySummarize.STALE_AFTER_MS` (2 h) must stay
 * above it, or a still-polling batch would be re-submitted underneath itself.
 */
export const MAX_POLL_ATTEMPTS = 12;

/**
 * Delay before the check that follows `attempt`.
 *
 * @param attempt - 1-based number of the check that just happened.
 */
export function nextPollDelayMs(attempt: number): number {
  const exponential = 2 ** Math.max(attempt, 1) * MINUTE_MS;
  return Math.min(exponential, MAX_POLL_INTERVAL_MS);
}

/** Total elapsed time covered by the full schedule, for documentation and tests. */
export function totalPollWindowMs(firstDelayMs: number): number {
  let total = firstDelayMs;
  for (let attempt = 1; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    total += nextPollDelayMs(attempt);
  }
  return total;
}
