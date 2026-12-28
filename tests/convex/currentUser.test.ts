import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import betterAuthTest from "@convex-dev/better-auth/test";
import { api, components } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

// convex/auth.ts reads SITE_URL at module load.
process.env.SITE_URL = "http://localhost:3000";

/**
 * A signed-in user as Better Auth really stores one: a `user` row with no
 * `userId` field (it is optional in the component schema and nothing sets it),
 * plus a live session. The identity carries what the Convex plugin puts in the
 * JWT: `subject` = the user's `_id`, `sessionId` = the session's `_id`.
 */
async function signIn(t: ReturnType<typeof convexTest>) {
  const now = Date.now();
  const { userId, sessionId } = await t.run(async (ctx) => {
    const user = await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: "user",
        data: {
          name: "Test User",
          email: "test@example.com",
          emailVerified: true,
          createdAt: now,
          updatedAt: now,
        },
      },
    });
    const session = await ctx.runMutation(components.betterAuth.adapter.create, {
      input: {
        model: "session",
        data: {
          userId: user._id,
          token: "test-session-token",
          expiresAt: now + 60 * 60 * 1000,
          createdAt: now,
          updatedAt: now,
        },
      },
    });
    return { userId: user._id as string, sessionId: session._id as string };
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("userProfiles", {
      userId,
      tier: "pro",
      summaryCount: 7,
      summaryLanguage: "auto",
      uiLocale: "fr",
      onboardingCompleted: true,
    });
  });

  return {
    userId,
    user: t.withIdentity({ subject: userId, sessionId, issuer: "test" }),
  };
}

function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  return t;
}

describe("auth.getCurrentUser", () => {
  it("returns null for a guest", async () => {
    const t = setup();
    expect(await t.query(api.auth.getCurrentUser, {})).toBeNull();
  });

  // Five server call sites feed `currentUser.userId` straight into
  // `users.getProfile`. The raw Better Auth document has no such field, so
  // every one of them sent `{}` and died on argument validation.
  it("returns a userId, equal to the user's Better Auth id", async () => {
    const t = setup();
    const { userId, user } = await signIn(t);

    const currentUser = await user.query(api.auth.getCurrentUser, {});

    expect(currentUser?.userId).toBe(userId);
    expect(currentUser?.email).toBe("test@example.com");
  });

  it("returns the userId that users.getProfile accepts", async () => {
    const t = setup();
    const { user } = await signIn(t);

    const currentUser = await user.query(api.auth.getCurrentUser, {});
    const profile = await user.query(api.users.getProfile, {
      userId: currentUser!.userId,
    });

    expect(profile?.tier).toBe("pro");
    expect(profile?.summaryCount).toBe(7);
  });
});
