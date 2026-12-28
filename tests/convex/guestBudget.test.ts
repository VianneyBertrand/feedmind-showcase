import { convexTest } from "convex-test";
import { describe, it, expect, afterEach, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import {
  GUEST_DAILY_LIMIT_PER_IP,
  GUEST_DAILY_LIMIT_TOTAL,
  GUEST_SUMMARIZE_ACTION,
  GUEST_ALL_USER_ID,
} from "../../convex/usageTracking";
import { GUEST_MAX_SUMMARIES } from "../../src/lib/config/popular-creators";
import { hashGuestIp } from "../../src/lib/guest-budget";

/**
 * `usageTracking.consumeGuestSummary` — the persistent guest budget that stands
 * between an anonymous caller of /api/summarize and the Anthropic bill.
 */

const modules = import.meta.glob("../../convex/**/*.ts");

process.env.INTERNAL_API_SECRET = "test-secret";
const SECRET = "test-secret";

const IP_A = hashGuestIp("203.0.113.1", SECRET);
const IP_B = hashGuestIp("203.0.113.2", SECRET);

afterEach(() => {
  vi.useRealTimers();
});

async function consume(t: ReturnType<typeof convexTest>, ipHash: string) {
  return t.mutation(api.usageTracking.consumeGuestSummary, { ipHash, secret: SECRET });
}

async function count(t: ReturnType<typeof convexTest>, userId: string, date: string) {
  return t.run(async (ctx) => {
    const row = await ctx.db
      .query("usageTracking")
      .withIndex("by_userId_action_date", (q) =>
        q.eq("userId", userId).eq("action", GUEST_SUMMARIZE_ACTION).eq("date", date)
      )
      .first();
    return row?.count ?? 0;
  });
}

/** Pre-fill a row, rather than looping through the mutations to reach the global cap. */
async function seed(t: ReturnType<typeof convexTest>, userId: string, date: string, n: number) {
  await t.run(async (ctx) => {
    await ctx.db.insert("usageTracking", { userId, action: GUEST_SUMMARIZE_ACTION, date, count: n });
  });
}

function freezeAt(iso: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
}

describe("guest budget caps", () => {
  it("mirrors the number the client promises a guest", () => {
    // convex/ cannot import src/, so the cap is a backend constant. This is
    // what keeps the two from drifting.
    expect(GUEST_DAILY_LIMIT_PER_IP).toBe(GUEST_MAX_SUMMARIES);
    expect(GUEST_DAILY_LIMIT_TOTAL).toBe(40);
  });
});

describe("consumeGuestSummary", () => {
  it("allows up to the per-IP cap, then refuses with reason 'ip'", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);

    for (let i = 0; i < GUEST_DAILY_LIMIT_PER_IP; i++) {
      expect(await consume(t, IP_A)).toEqual({ allowed: true });
    }
    expect(await consume(t, IP_A)).toEqual({
      allowed: false, reason: "ip", limit: GUEST_DAILY_LIMIT_PER_IP,
    });

    expect(await count(t, `guest:ip:${IP_A}`, "2026-12-20")).toBe(GUEST_DAILY_LIMIT_PER_IP);
    expect(await count(t, GUEST_ALL_USER_ID, "2026-12-20")).toBe(GUEST_DAILY_LIMIT_PER_IP);
  });

  it("a different IP is still allowed when one is capped", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);
    await seed(t, `guest:ip:${IP_A}`, "2026-12-20", GUEST_DAILY_LIMIT_PER_IP);

    expect((await consume(t, IP_A)).allowed).toBe(false);
    expect(await consume(t, IP_B)).toEqual({ allowed: true });
  });

  it("the global cap refuses every IP with reason 'global'", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);
    await seed(t, GUEST_ALL_USER_ID, "2026-12-20", GUEST_DAILY_LIMIT_TOTAL);

    expect(await consume(t, IP_B)).toEqual({
      allowed: false, reason: "global", limit: GUEST_DAILY_LIMIT_TOTAL,
    });
  });

  it("a refused call increments nothing", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);
    await seed(t, GUEST_ALL_USER_ID, "2026-12-20", GUEST_DAILY_LIMIT_TOTAL);
    await seed(t, `guest:ip:${IP_A}`, "2026-12-20", 3);

    await consume(t, IP_A); // refused: global
    await consume(t, IP_B); // refused: global

    expect(await count(t, GUEST_ALL_USER_ID, "2026-12-20")).toBe(GUEST_DAILY_LIMIT_TOTAL);
    expect(await count(t, `guest:ip:${IP_A}`, "2026-12-20")).toBe(3);
    expect(await count(t, `guest:ip:${IP_B}`, "2026-12-20")).toBe(0);
  });

  it("an IP refused on its own cap does not spend the global budget", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);
    await seed(t, `guest:ip:${IP_A}`, "2026-12-20", GUEST_DAILY_LIMIT_PER_IP);
    await seed(t, GUEST_ALL_USER_ID, "2026-12-20", 50);

    expect((await consume(t, IP_A)).allowed).toBe(false);
    expect(await count(t, GUEST_ALL_USER_ID, "2026-12-20")).toBe(50);
  });

  it("a new UTC day resets both caps", async () => {
    freezeAt("2026-12-20T23:59:00Z");
    const t = convexTest(schema, modules);
    await seed(t, `guest:ip:${IP_A}`, "2026-12-20", GUEST_DAILY_LIMIT_PER_IP);
    await seed(t, GUEST_ALL_USER_ID, "2026-12-20", GUEST_DAILY_LIMIT_TOTAL);
    expect((await consume(t, IP_A)).allowed).toBe(false);

    vi.setSystemTime(new Date("2026-12-21T00:01:00Z"));
    expect(await consume(t, IP_A)).toEqual({ allowed: true });
    expect(await count(t, `guest:ip:${IP_A}`, "2026-12-21")).toBe(1);
  });

  it("refuses a raw IP in place of a hash, so none can land in the table", async () => {
    const t = convexTest(schema, modules);
    await expect(consume(t, "203.0.113.1")).rejects.toThrow();
  });
});

describe("hashGuestIp", () => {
  it("is stable, short hex, keyed, and does not contain the IP", () => {
    expect(hashGuestIp("203.0.113.1", SECRET)).toBe(IP_A);
    expect(IP_A).toMatch(/^[0-9a-f]{16}$/);
    expect(IP_A).not.toBe(IP_B);
    expect(hashGuestIp("203.0.113.1", "another-key")).not.toBe(IP_A);
  });
});

// ---------------------------------------------------------------------------
// The secret guard — the load-bearing negatives (see publicApiSecurity.test.ts)
// ---------------------------------------------------------------------------

describe("consumeGuestSummary rejects untrusted callers", () => {
  it("refuses a call with no secret", async () => {
    const t = convexTest(schema, modules);
    await expect(
      // @ts-expect-error — intentionally omitting the required secret arg
      t.mutation(api.usageTracking.consumeGuestSummary, { ipHash: IP_A })
    ).rejects.toThrow();
  });

  it("refuses a wrong secret", async () => {
    const t = convexTest(schema, modules);
    await expect(
      t.mutation(api.usageTracking.consumeGuestSummary, { ipHash: IP_A, secret: "not-the-secret" })
    ).rejects.toThrow();
  });

  it("fails closed when INTERNAL_API_SECRET is unset on the deployment", async () => {
    const t = convexTest(schema, modules);
    const saved = process.env.INTERNAL_API_SECRET;
    delete process.env.INTERNAL_API_SECRET;
    try {
      await expect(
        t.mutation(api.usageTracking.consumeGuestSummary, { ipHash: IP_A, secret: "" })
      ).rejects.toThrow();
    } finally {
      process.env.INTERNAL_API_SECRET = saved;
    }
  });

  it("a refused caller spends nothing", async () => {
    freezeAt("2026-12-20T10:00:00Z");
    const t = convexTest(schema, modules);
    await expect(
      t.mutation(api.usageTracking.consumeGuestSummary, { ipHash: IP_A, secret: "not-the-secret" })
    ).rejects.toThrow();
    expect(await count(t, `guest:ip:${IP_A}`, "2026-12-20")).toBe(0);
  });
});
