/**
 * Derives the summary state shown on a feed tile from a video's summarization
 * fields. Pure function — safe in Convex queries and unit-testable.
 *
 * States:
 * - "ready"      — a takeaway exists → show it.
 * - "processing" — still being summarized, OR a failure that can still be
 *                  retried (attempts < MAX_SUMMARIZE_ATTEMPTS). Shown as
 *                  "Résumé en cours…".
 * - "failed"     — summarization failed and retries are exhausted. Shown as
 *                  "Résumé indisponible".
 * - "onRequest"  — nobody will summarize it unless it is opened: the plan no
 *                  longer covers this creator (`planChannels.ts`), or the
 *                  video has waited too long. Shown as "Résumé sur demande".
 *
 * A takeaway always wins: if one exists the state is "ready" regardless of
 * status. "failed" is deliberately only surfaced once retries are exhausted, so
 * a transient failure mid-pipeline never shows a false alarm.
 */

/** Matches MAX_ATTEMPTS in convex/cron/retrySummarize.ts. */
export const MAX_SUMMARIZE_ATTEMPTS = 3;

/**
 * How long after we first saw a video the crons still summarize it. Without a
 * limit, a channel that comes back after a pause would bring months of videos
 * to pay for at once: unfollowing one creator after another would do it.
 */
export const AUTO_SUMMARY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type SummaryState = "ready" | "processing" | "failed" | "onRequest";

export function deriveSummaryState(
  summarizeStatus: string | undefined,
  summarizeAttempts: number | undefined,
  hasTakeaway: boolean,
  { creatorPaused = false, ageMs = 0 }: { creatorPaused?: boolean; ageMs?: number } = {},
): SummaryState {
  if (hasTakeaway) return "ready";
  if (
    summarizeStatus === "failed" &&
    (summarizeAttempts ?? 0) >= MAX_SUMMARIZE_ATTEMPTS
  ) {
    return "failed";
  }
  if (ageMs > AUTO_SUMMARY_MAX_AGE_MS) return "onRequest";
  // Already running for someone else: it will show here too.
  if (creatorPaused && summarizeStatus !== "processing") return "onRequest";
  return "processing";
}
