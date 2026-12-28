/**
 * Does a failed summary use up one of the video's three attempts?
 *
 * Only a failure that says something about the video should: after three of
 * them `cron/retrySummarize.ts` stops trying for good. In 2026 the Anthropic
 * account ran out of credit and 210 videos were frozen that way, for a reason
 * that had nothing to do with them.
 *
 * A failure is free of charge when both are true:
 * - the cause is on Anthropic's side or in our account, so the same request
 *   can succeed later;
 * - retrying costs nothing while it lasts. Errored, canceled and expired batch
 *   requests are not billed, and the transcript is already cached.
 *
 * Two failures therefore keep counting although the video may be fine: a
 * transcript that could not be fetched (each retry calls paid providers) and a
 * batch we gave up polling (some of its requests may have been billed).
 *
 * A submit refused as a whole is always free of charge: `batches.create`
 * validates each request later, so it cannot fail because of one video.
 */

import type Anthropic from "@anthropic-ai/sdk";

type UnsuccessfulResult = Exclude<
  Anthropic.Messages.MessageBatchResult,
  { type: "succeeded" }
>;

export function batchFailureCounts(result: UnsuccessfulResult): boolean {
  if (result.type !== "errored") return false;

  const { type, message } = result.error.error;
  // An empty balance is reported as an invalid request too.
  return type === "invalid_request_error" && !/credit balance/i.test(message);
}
