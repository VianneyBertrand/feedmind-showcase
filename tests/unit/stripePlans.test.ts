import { describe, it, expect } from "vitest";
import {
  resolveTier,
  StripePlanConfigError,
} from "../../src/lib/stripe-plans";

/**
 * The tier a Stripe price grants.
 *
 * The assertions that matter are the ones about *not knowing*: the previous
 * implementation resolved anything it didn't recognise to `free`, so a missing
 * env var (both keys collapsing onto the string "undefined") or an unfamiliar
 * price ID downgraded a customer at the moment they paid.
 */

const CONFIG = { pro: "price_pro_123", premium: "price_premium_456" };

describe("resolveTier — known prices", () => {
  it("maps the configured pro price", () => {
    expect(resolveTier("price_pro_123", CONFIG)).toBe("pro");
  });

  it("maps the configured premium price", () => {
    expect(resolveTier("price_premium_456", CONFIG)).toBe("premium");
  });
});

describe("resolveTier — an unknown price is never free", () => {
  it("returns null for a price it does not recognise", () => {
    // A price created in the Stripe dashboard, or a legacy one. The caller must
    // leave the tier alone; returning "free" here cancels a live subscription.
    expect(resolveTier("price_created_last_week", CONFIG)).toBeNull();
  });

  it("returns null rather than guessing when the price is missing", () => {
    expect(resolveTier(undefined, CONFIG)).toBeNull();
    expect(resolveTier(null, CONFIG)).toBeNull();
  });

  it("never returns 'free' for any input", () => {
    const inputs = ["price_pro_123", "price_premium_456", "nope", "", undefined, null];
    for (const input of inputs) {
      expect(resolveTier(input, CONFIG)).not.toBe("free");
    }
  });
});

describe("resolveTier — a misconfigured deployment fails loudly", () => {
  it("throws when the pro price is unset", () => {
    expect(() => resolveTier("price_pro_123", { pro: undefined, premium: "p" }))
      .toThrow(StripePlanConfigError);
  });

  it("throws when the premium price is unset", () => {
    expect(() => resolveTier("price_pro_123", { pro: "p", premium: undefined }))
      .toThrow(StripePlanConfigError);
  });

  it("names every missing variable so the fix is obvious", () => {
    expect(() => resolveTier("x", { pro: undefined, premium: undefined }))
      .toThrow(/STRIPE_PRICE_PRO, STRIPE_PRICE_PREMIUM/);
  });

  it("throws instead of silently resolving a real price to free", () => {
    // This is the exact production scenario: env vars absent on the deployment,
    // a genuine Stripe price arriving on checkout.session.completed.
    expect(() => resolveTier("price_live_real", { pro: undefined, premium: undefined }))
      .toThrow(StripePlanConfigError);
  });
});
