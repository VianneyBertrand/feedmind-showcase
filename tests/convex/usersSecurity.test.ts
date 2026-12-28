import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { signUp, testDatabase } from "./signIn";

const modules = import.meta.glob("../../convex/**/*.ts");

// The trusted-backend mutations/queries read this at runtime (convex-test reads
// process.env). Matches the value the "valid secret" cases pass.
process.env.INTERNAL_API_SECRET = "test-secret";

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

// Seed a profile directly (bypasses createProfile's welcome-email scheduling,
// which schedules an internal action that isn't runnable under convex-test).
async function seedProfile(
  t: ReturnType<typeof convexTest>,
  userId: string,
  tier: "free" | "pro" | "premium" = "free"
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("userProfiles", {
      userId,
      tier,
      summaryCount: 0,
      summaryLanguage: "auto",
      uiLocale: "auto",
      onboardingCompleted: false,
    });
  });
}


describe("users.updateTier — internal secret guard", () => {
  it("throws when called without a secret", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-1");
    await seedProfile(t, "user-1");

    await expect(
      // @ts-expect-error — intentionally omitting the required secret arg
      t.mutation(api.users.updateTier, { userId: "user-1", tier: "premium" })
    ).rejects.toThrow();

    // Tier unchanged
    const profile = await user.query(api.users.getProfile, { userId: "user-1" });
    expect(profile?.tier).toBe("free");
  });

  it("throws when called with a wrong secret", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-2");
    await seedProfile(t, "user-2");

    await expect(
      t.mutation(api.users.updateTier, {
        userId: "user-2",
        tier: "premium",
        secret: "wrong-secret",
      })
    ).rejects.toThrow(/Invalid internal secret/);

    const profile = await user.query(api.users.getProfile, { userId: "user-2" });
    expect(profile?.tier).toBe("free");
  });

  it("succeeds with the correct secret", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-3");
    await seedProfile(t, "user-3");

    await t.mutation(api.users.updateTier, {
      userId: "user-3",
      tier: "premium",
      secret: "test-secret",
    });

    const profile = await user.query(api.users.getProfile, { userId: "user-3" });
    expect(profile?.tier).toBe("premium");
  });
});

describe("users.createProfile — auth-derived, tier forced to free", () => {
  it("ignores a spoofed premium tier and forces free", async () => {
    const t = testDatabase();
    const userId = await signUp(t, "new@example.com");
    const user = asUser(t, userId);

    // createProfile schedules a welcome email (internal action) via runAfter(0),
    // which has no place in this test. Fake
    // timers capture the enqueue without ever firing it, avoiding an unhandled
    // rejection from the deferred action.
    vi.useFakeTimers();
    try {
      // A crafted client cannot pass `tier` anymore — the arg is gone. Even the
      // uiLocale-only call must yield a free-tier profile derived from auth.
      await user.mutation(api.users.createProfile, { uiLocale: "en" });

      const profile = await user.query(api.users.getProfile, {
        userId,
      });
      expect(profile?.tier).toBe("free");
      expect(profile?.userId).toBe(userId);
      expect(profile?.summaryCount).toBe(0);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it("throws when unauthenticated (no identity)", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.mutation(api.users.createProfile, { uiLocale: "en" })
    ).rejects.toThrow();
  });
});

describe("users.getProfile — self only", () => {
  it("returns null when querying another user's profile", async () => {
    const t = convexTest(schema, modules);

    // Victim has a premium profile holding a Stripe customer id.
    await seedProfile(t, "victim", "premium");
    await t.run(async (ctx) => {
      const doc = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", "victim"))
        .first();
      if (doc) await ctx.db.patch(doc._id, { stripeCustomerId: "cus_secret_123" });
    });

    // Attacker (different identity) tries to read the victim's profile.
    const attacker = asUser(t, "attacker");
    const leaked = await attacker.query(api.users.getProfile, {
      userId: "victim",
    });
    expect(leaked).toBeNull();
  });

  it("returns null when unauthenticated", async () => {
    const t = convexTest(schema, modules);
    await seedProfile(t, "victim2");

    const leaked = await t.query(api.users.getProfile, { userId: "victim2" });
    expect(leaked).toBeNull();
  });

  it("returns own profile when authenticated", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "self");
    await seedProfile(t, "self");

    const profile = await user.query(api.users.getProfile, { userId: "self" });
    expect(profile?.userId).toBe("self");
  });
});

describe("users.getByStripeCustomerId — internal secret guard", () => {
  it("throws without a valid secret", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.query(api.users.getByStripeCustomerId, {
        stripeCustomerId: "cus_x",
        secret: "wrong",
      })
    ).rejects.toThrow(/Invalid internal secret/);
  });

  it("returns the profile with the correct secret", async () => {
    const t = convexTest(schema, modules);
    await seedProfile(t, "stripe-user");
    await t.run(async (ctx) => {
      const doc = await ctx.db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", "stripe-user"))
        .first();
      if (doc) await ctx.db.patch(doc._id, { stripeCustomerId: "cus_ok" });
    });

    const profile = await t.query(api.users.getByStripeCustomerId, {
      stripeCustomerId: "cus_ok",
      secret: "test-secret",
    });
    expect(profile?.userId).toBe("stripe-user");
  });
});
