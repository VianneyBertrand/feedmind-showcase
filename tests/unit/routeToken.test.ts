import { describe, it, expect, beforeAll } from "vitest";
import { generateSummaryToken, verifySummaryToken } from "../../convex/lib/signedToken";
import { decodeRouteToken } from "../../src/lib/summary/route-token";

/**
 * The `/summary/[token]` route parameter.
 *
 * Next.js does not hand a page's two entry points the same string. With a signed
 * token in the path, `generateMetadata` received `videoId:hmac` while the page
 * component received `videoId%3Ahmac` — separator still percent-encoded. The
 * verifier splits on the last colon, found none, and returned null, so every
 * digest "Read the summary" link 404'd even though the metadata pass had just
 * resolved the same video.
 */

const TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef";

beforeAll(() => {
  process.env.CRON_SECRET = TEST_SECRET;
});

describe("decodeRouteToken", () => {
  it("verifies a token whose separator arrived percent-encoded", () => {
    const token = generateSummaryToken("STjh1lKg6u8");
    const asDeliveredToThePage = token.replace(":", "%3A");

    expect(verifySummaryToken(asDeliveredToThePage)).toBeNull(); // the bug
    expect(verifySummaryToken(decodeRouteToken(asDeliveredToThePage))).toBe("STjh1lKg6u8");
  });

  it("leaves an already-decoded token untouched", () => {
    const token = generateSummaryToken("dQw4w9WgXcQ");
    expect(verifySummaryToken(decodeRouteToken(token))).toBe("dQw4w9WgXcQ");
  });

  it("returns the raw string for a malformed escape rather than throwing", () => {
    // A stranger typing a stray `%` into the URL must get a 404, not a 500.
    expect(decodeRouteToken("not%zz-a-token")).toBe("not%zz-a-token");
  });

  it("does not turn a bare video ID into something that verifies", () => {
    expect(verifySummaryToken(decodeRouteToken("dQw4w9WgXcQ"))).toBeNull();
  });
});
