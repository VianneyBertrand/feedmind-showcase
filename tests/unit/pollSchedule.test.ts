import { describe, it, expect } from "vitest";
import {
  nextPollDelayMs,
  totalPollWindowMs,
  MAX_POLL_ATTEMPTS,
  MAX_POLL_INTERVAL_MS,
} from "../../convex/lib/pollSchedule";

/**
 * The batch-polling schedule.
 *
 * Each wake-up is a `"use node"` action that cold-starts and holds an HTTPS
 * call, billed in Convex action compute. The property worth pinning is the one
 * that costs money — total invocations per batch — alongside the constraint
 * that stops the retry cron from re-submitting a batch that is still in flight.
 */

const MINUTE = 60 * 1000;
const FIRST_DELAY_MS = 60 * 1000; // autoSummarize schedules the first check at 60s

describe("nextPollDelayMs", () => {
  it("backs off exponentially at first", () => {
    expect(nextPollDelayMs(1)).toBe(2 * MINUTE);
    expect(nextPollDelayMs(2)).toBe(4 * MINUTE);
    expect(nextPollDelayMs(3)).toBe(8 * MINUTE);
  });

  it("stops growing at the ceiling", () => {
    // Unbounded doubling would overshoot the retry cron's 2 h stale threshold
    // in a couple more steps.
    expect(nextPollDelayMs(4)).toBe(MAX_POLL_INTERVAL_MS);
    expect(nextPollDelayMs(12)).toBe(MAX_POLL_INTERVAL_MS);
    expect(nextPollDelayMs(99)).toBe(MAX_POLL_INTERVAL_MS);
  });

  it("never returns zero or negative, whatever it is handed", () => {
    // A zero delay would reschedule instantly and spin.
    for (const attempt of [0, -1, -100]) {
      expect(nextPollDelayMs(attempt)).toBeGreaterThan(0);
    }
  });
});

describe("the schedule as a whole", () => {
  it("costs 12 invocations per batch, not 45", () => {
    // The whole point of the change: same ceiling, 73% fewer wake-ups.
    expect(MAX_POLL_ATTEMPTS).toBe(12);
  });

  it("still covers at least the old ~91 min ceiling", () => {
    expect(totalPollWindowMs(FIRST_DELAY_MS)).toBeGreaterThanOrEqual(91 * MINUTE);
  });

  it("stays under the retry cron's 2 h stale threshold", () => {
    // retrySummarize re-submits anything stuck in pending/processing for more
    // than 2 h. If the poll window reached that, a batch still legitimately in
    // flight would be re-submitted underneath itself and billed twice.
    const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
    expect(totalPollWindowMs(FIRST_DELAY_MS)).toBeLessThan(STALE_AFTER_MS);
  });

  it("checks tightly in the first quarter-hour, where batches usually land", () => {
    let elapsed = FIRST_DELAY_MS;
    let checksInFirst15Min = 1;
    for (let attempt = 1; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      elapsed += nextPollDelayMs(attempt);
      if (elapsed <= 15 * MINUTE) checksInFirst15Min++;
    }
    expect(checksInFirst15Min).toBeGreaterThanOrEqual(4);
  });
});
