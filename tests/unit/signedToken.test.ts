import { describe, it, expect, beforeAll } from "vitest";
import {
  generateUnsubscribeToken,
  verifyUnsubscribeToken,
  generateSummaryToken,
  verifySummaryToken,
  signToken,
  verifyToken,
} from "../../convex/lib/signedToken";

/**
 * Signed tokens.
 *
 * This replaces `unsubscribeToken.test.ts`, which existed to check that two
 * mirrored implementations still agreed with each other. There is one
 * implementation now, so the tests can be about the properties that matter:
 * tampering is rejected, a foreign secret is rejected, and a token minted for
 * one purpose does not open another.
 */

const TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef";

beforeAll(() => {
  process.env.CRON_SECRET = TEST_SECRET;
});

describe("round trip", () => {
  it("recovers the userId from an unsubscribe token", () => {
    expect(verifyUnsubscribeToken(generateUnsubscribeToken("user_abc123"))).toBe("user_abc123");
  });

  it("recovers the videoId from a summary token", () => {
    expect(verifySummaryToken(generateSummaryToken("dQw4w9WgXcQ"))).toBe("dQw4w9WgXcQ");
  });

  it("preserves a payload that itself contains a colon", () => {
    // The signature is split off from the right, so a colon in the payload is
    // not a truncation point.
    expect(verifyToken("summary", signToken("summary", "a:b:c"))).toBe("a:b:c");
  });
});

describe("rejection", () => {
  it("rejects a tampered signature", () => {
    const token = generateSummaryToken("vid_1");
    const cut = token.lastIndexOf(":");
    const hmac = token.slice(cut + 1);
    const flipped = (hmac[0] === "a" ? "b" : "a") + hmac.slice(1);
    expect(verifySummaryToken(`${token.slice(0, cut)}:${flipped}`)).toBeNull();
  });

  it("rejects a bare payload with no signature", () => {
    // The exact production case: `/summary/dQw4w9WgXcQ` used to resolve, which
    // made every video in the database reachable at a guessable address.
    expect(verifySummaryToken("dQw4w9WgXcQ")).toBeNull();
  });

  it("rejects an empty signature", () => {
    expect(verifySummaryToken("dQw4w9WgXcQ:")).toBeNull();
  });

  it("rejects a token signed with a different secret", () => {
    const token = generateSummaryToken("vid_2");
    process.env.CRON_SECRET = "a-completely-different-secret-value";
    expect(verifySummaryToken(token)).toBeNull();
    process.env.CRON_SECRET = TEST_SECRET;
  });

  it("throws rather than signing with no secret at all", () => {
    const saved = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    try {
      expect(() => generateSummaryToken("vid_3")).toThrow(/CRON_SECRET/);
    } finally {
      process.env.CRON_SECRET = saved;
    }
  });
});

describe("domain separation", () => {
  it("an unsubscribe token does not open a summary page", () => {
    // Without a purpose in the HMAC input, a user ID shaped like a video ID
    // would yield a token valid for both.
    const token = generateUnsubscribeToken("dQw4w9WgXcQ");
    expect(verifyUnsubscribeToken(token)).toBe("dQw4w9WgXcQ");
    expect(verifySummaryToken(token)).toBeNull();
  });

  it("a summary token does not unsubscribe anyone", () => {
    const token = generateSummaryToken("user_victim");
    expect(verifyUnsubscribeToken(token)).toBeNull();
  });
});
