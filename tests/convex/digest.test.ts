import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

// disableByUserId is a trusted-backend mutation guarded by the shared secret.
process.env.INTERNAL_API_SECRET = "test-secret";

function asUser(t: ReturnType<typeof convexTest>, userId: string) {
  return t.withIdentity({ subject: userId, issuer: "test" });
}

describe("digest preferences", () => {
  it("returns null when no preferences exist", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-new");

    const prefs = await user.query(api.digest.getPreferences);
    expect(prefs).toBeNull();
  });

  it("setPreferences creates and updates", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-digest");

    await user.mutation(api.digest.setPreferences, {
      enabled: true,
      sendHour: 9,
      timezone: "Europe/Paris",
    });

    let prefs = await user.query(api.digest.getPreferences);
    expect(prefs).toMatchObject({
      enabled: true,
      sendHour: 9,
      timezone: "Europe/Paris",
      digestIncludeUntagged: true, // default
    });

    // Update
    await user.mutation(api.digest.setPreferences, {
      enabled: false,
      sendHour: 18,
      timezone: "America/New_York",
      digestIncludeUntagged: false,
    });

    prefs = await user.query(api.digest.getPreferences);
    expect(prefs).toMatchObject({
      enabled: false,
      sendHour: 18,
      timezone: "America/New_York",
      digestIncludeUntagged: false,
    });
  });

  it("disableByUserId disables digest", async () => {
    const t = convexTest(schema, modules);
    const user = asUser(t, "user-unsub");

    await user.mutation(api.digest.setPreferences, {
      enabled: true,
      sendHour: 8,
      timezone: "Europe/Paris",
    });

    // Disable via trusted-backend mutation (used by unsubscribe route)
    await t.mutation(api.digest.disableByUserId, {
      userId: "user-unsub",
      secret: "test-secret",
    });

    const prefs = await user.query(api.digest.getPreferences);
    expect(prefs?.enabled).toBe(false);
  });
});
