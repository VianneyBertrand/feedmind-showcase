import { describe, it, expect } from "vitest";
import { AUTO_SUMMARY_MAX_AGE_MS, deriveSummaryState, MAX_SUMMARIZE_ATTEMPTS } from "../../convex/lib/summaryState";

/**
 * deriveSummaryState decides which of the 3 tile states a feed video is in.
 * Decision B: a video that failed but can still be retried (attempts <
 * MAX_SUMMARIZE_ATTEMPTS) stays "processing" — "failed" is only shown once
 * retries are exhausted, so the user never sees a false alarm mid-pipeline.
 */
describe("deriveSummaryState", () => {
  it("is 'ready' whenever a takeaway exists, whatever the status", () => {
    expect(deriveSummaryState("done", 0, true)).toBe("ready");
    expect(deriveSummaryState("failed", 99, true)).toBe("ready"); // takeaway wins
    expect(deriveSummaryState(undefined, undefined, true)).toBe("ready");
  });

  it("is 'processing' while pending/processing with no takeaway", () => {
    expect(deriveSummaryState("pending", 0, false)).toBe("processing");
    expect(deriveSummaryState("processing", 0, false)).toBe("processing");
    expect(deriveSummaryState(undefined, undefined, false)).toBe("processing");
  });

  it("folds a still-retrying failure into 'processing' (Decision B)", () => {
    expect(deriveSummaryState("failed", 1, false)).toBe("processing");
    expect(deriveSummaryState("failed", MAX_SUMMARIZE_ATTEMPTS - 1, false)).toBe("processing");
  });

  it("is 'failed' only once retries are exhausted", () => {
    expect(deriveSummaryState("failed", MAX_SUMMARIZE_ATTEMPTS, false)).toBe("failed");
    expect(deriveSummaryState("failed", 99, false)).toBe("failed");
  });

  it("treats a done-but-takeaway-less video as 'processing', not 'failed'", () => {
    expect(deriveSummaryState("done", 0, false)).toBe("processing");
  });

  it("is on request when nobody will summarize it", () => {
    expect(deriveSummaryState("pending", 0, false, { creatorPaused: true })).toBe("onRequest");
    expect(deriveSummaryState("failed", 1, false, { creatorPaused: true })).toBe("onRequest");
    expect(deriveSummaryState("processing", 0, false, { creatorPaused: true })).toBe("processing");
    expect(deriveSummaryState("pending", 0, true, { creatorPaused: true })).toBe("ready");
    expect(deriveSummaryState("failed", MAX_SUMMARIZE_ATTEMPTS, false, { creatorPaused: true })).toBe("failed");
    expect(deriveSummaryState("processing", 0, false, { ageMs: AUTO_SUMMARY_MAX_AGE_MS + 1 })).toBe("onRequest");
  });
});
