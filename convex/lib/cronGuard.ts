/**
 * Whether this deployment is the one that runs the scheduled jobs.
 *
 * `convex/crons.ts` is code, not configuration: every deployment that receives
 * it receives the schedule. There is no `crons.prodOnly(...)`. So without a
 * guard, the dev deployment independently fetches RSS every 30 minutes,
 * summarizes through the Anthropic Batch API, fetches transcripts through
 * TranscriptAPI/Supadata and indexes embeddings through Voyage — duplicating
 * every unit of paid work the production deployment already did, for summaries
 * nobody will read.
 *
 * **Opt-in, never opt-out.** A new deployment stays silent until someone
 * deliberately runs `npx convex env set CRONS_ENABLED true`. Opt-out would work
 * right up until the day someone forgets, which is exactly how the digest cron
 * came to mail real users twice (see `cron/dailyDigest.ts`).
 *
 * Enabling it in dev is the correct thing to do *while actively working on a
 * cron* — watching the real cycle against real feeds is the point of having a
 * dev deployment. Unset it when you're done; the cost of leaving it on is paid
 * continuously, laptop closed included.
 *
 * Pure and dependency-free so the rule stays testable.
 */
export function cronsEnabled(): boolean {
  return process.env.CRONS_ENABLED === "true";
}

/**
 * Guard for the top of a scheduled job's handler.
 *
 * ```ts
 * if (skipCron("fetch-videos")) return;
 * ```
 *
 * @returns true when this deployment must not run the job (and says so in the
 *   logs, so a silent dev deployment is legible rather than mysterious).
 */
export function skipCron(jobName: string): boolean {
  if (cronsEnabled()) return false;

  console.log(
    `[${jobName}] CRONS_ENABLED is not 'true' on this deployment, skipping.`
  );
  return true;
}
