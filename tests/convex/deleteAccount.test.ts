import { convexTest } from "convex-test";
import { describe, it, expect, vi } from "vitest";
import { api, components } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { signUp, testDatabase } from "./signIn";

/**
 * users.deleteAccount is reachable only through DELETE /api/account, which
 * cancels the Stripe subscription first. A browser calling the mutation
 * directly would delete the data and leave the card being charged, so the
 * shared secret is required on top of the session.
 */

const modules = import.meta.glob("../../convex/**/*.ts");

process.env.INTERNAL_API_SECRET = "test-secret";

async function signInRows(t: ReturnType<typeof convexTest>, model: string) {
  return t.run(async (ctx) => {
    const { page } = await ctx.runQuery(components.betterAuth.adapter.findMany, {
      model,
      paginationOpts: { numItems: 100, cursor: null },
    } as never);
    return page as Record<string, unknown>[];
  });
}

async function seed(t: ReturnType<typeof convexTest>, userId: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("userProfiles", {
      userId,
      tier: "pro",
      summaryCount: 0,
      summaryLanguage: "auto",
      uiLocale: "auto",
      onboardingCompleted: false,
      stripeCustomerId: "cus_1",
    });
    await ctx.db.insert("digestPreferences", {
      userId,
      enabled: true,
      sendHour: 8,
      timezone: "Europe/Paris",
      digestIncludeUntagged: false,
    });
  });
}

async function profileCount(t: ReturnType<typeof convexTest>) {
  return t.run(async (ctx) => (await ctx.db.query("userProfiles").collect()).length);
}

describe("users.deleteAccount", () => {
  it("refuses a signed-in browser without the secret", async () => {
    const t = convexTest(schema, modules);
    await seed(t, "user-1");
    const user = t.withIdentity({ subject: "user-1", issuer: "test" });

    await expect(
      // @ts-expect-error — intentionally omitting the required secret arg
      user.mutation(api.users.deleteAccount, {})
    ).rejects.toThrow();
    await expect(
      user.mutation(api.users.deleteAccount, { secret: "not-the-secret" })
    ).rejects.toThrow();

    expect(await profileCount(t)).toBe(1);
  });

  it("refuses the secret without a session", async () => {
    const t = convexTest(schema, modules);
    await seed(t, "user-1");

    await expect(
      t.mutation(api.users.deleteAccount, { secret: "test-secret" })
    ).rejects.toThrow();

    expect(await profileCount(t)).toBe(1);
  });

  it("deletes only the caller's data for the trusted backend", async () => {
    const t = testDatabase();
    await seed(t, "user-1");
    await seed(t, "user-2");
    const user = t.withIdentity({ subject: "user-1", issuer: "test" });

    await user.mutation(api.users.deleteAccount, { secret: "test-secret" });

    const left = await t.run(async (ctx) => ({
      profiles: (await ctx.db.query("userProfiles").collect()).map((p) => p.userId),
      digests: (await ctx.db.query("digestPreferences").collect()).map((d) => d.userId),
    }));
    expect(left).toEqual({ profiles: ["user-2"], digests: ["user-2"] });
  });

  it("erases the caller's sign-in record, and nobody else's", async () => {
    const t = testDatabase();
    const leaving = await signUp(t, "leaving@example.com");
    const staying = await signUp(t, "staying@example.com");
    await seed(t, leaving);
    const user = t.withIdentity({ subject: leaving, issuer: "test" });

    vi.useFakeTimers(); // the login links are erased by a scheduled function
    try {
      await user.mutation(api.users.deleteAccount, { secret: "test-secret" });
      await t.finishAllScheduledFunctions(vi.runAllTimers);
    } finally {
      vi.useRealTimers();
    }

    expect((await signInRows(t, "user")).map((row) => row._id)).toEqual([staying]);
    for (const model of ["account", "session"]) {
      expect((await signInRows(t, model)).map((row) => row.userId)).toEqual([staying, staying]);
    }
    expect((await signInRows(t, "verification")).map((row) => row.identifier)).toEqual([
      "link-staying@example.com",
    ]);
  });

  it("does not come back when a page left open asks for a profile", async () => {
    const t = testDatabase();
    const leaving = await signUp(t, "leaving@example.com");
    await seed(t, leaving);
    const user = t.withIdentity({ subject: leaving, issuer: "test" });
    await user.mutation(api.users.deleteAccount, { secret: "test-secret" });

    await expect(user.mutation(api.users.createProfile, {})).rejects.toThrow(
      /no longer exists/
    );
    expect(await profileCount(t)).toBe(0);
  });
});
