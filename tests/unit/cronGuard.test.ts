import { describe, it, expect, afterEach, vi } from "vitest";
import { cronsEnabled, skipCron } from "../../convex/lib/cronGuard";

/**
 * Which deployment runs the scheduled jobs.
 *
 * `convex/crons.ts` is code, so every deployment that receives it receives the
 * schedule — the dev deployment was independently fetching RSS, summarizing
 * through the Anthropic Batch API and indexing embeddings through Voyage,
 * duplicating every unit of paid work prod had already done.
 *
 * The assertions that matter are the ones about *absence*: anything other than
 * the exact string "true" must mean off, so a deployment that was never
 * configured stays silent rather than quietly billing.
 */

const saved = process.env.CRONS_ENABLED;
afterEach(() => {
  if (saved === undefined) delete process.env.CRONS_ENABLED;
  else process.env.CRONS_ENABLED = saved;
  vi.restoreAllMocks();
});

describe("cronsEnabled", () => {
  it("is on for exactly the string 'true'", () => {
    process.env.CRONS_ENABLED = "true";
    expect(cronsEnabled()).toBe(true);
  });

  it("is off when the variable was never set", () => {
    // The default a fresh deployment gets. It must cost nothing.
    delete process.env.CRONS_ENABLED;
    expect(cronsEnabled()).toBe(false);
  });

  it("is off for anything that merely looks truthy", () => {
    // "1", "yes" and "TRUE" are what a hurried `env set` produces. Treating any
    // of them as on would make the flag unreliable in the direction that costs
    // money, so the comparison stays exact.
    for (const value of ["1", "yes", "TRUE", "True", "on", "", " true"]) {
      process.env.CRONS_ENABLED = value;
      expect(cronsEnabled(), `value: ${JSON.stringify(value)}`).toBe(false);
    }
  });
});

describe("skipCron", () => {
  it("tells an enabled deployment to proceed, silently", () => {
    process.env.CRONS_ENABLED = "true";
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(skipCron("fetch-videos")).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it("tells a disabled deployment to stop, and says which job", () => {
    // A silent dev deployment should be legible in the logs, not mysterious.
    delete process.env.CRONS_ENABLED;
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    expect(skipCron("fetch-videos")).toBe(true);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("fetch-videos"));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("CRONS_ENABLED"));
  });
});
