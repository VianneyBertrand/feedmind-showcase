import { internalQuery, internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { requireInternalSecret } from "./lib/auth";
import { FREE_MAX_SUMMARIES, FREE_SHORTS_PER_DAY } from "./lib/tierLimits";

// Get usage count for a user/action/date
export const getCount = internalQuery({
  args: {
    userId: v.string(),
    action: v.string(),
    date: v.string(),
  },
  handler: async (ctx, { userId, action, date }) => {
    const entry = await ctx.db
      .query("usageTracking")
      .withIndex("by_userId_action_date", (q) =>
        q.eq("userId", userId).eq("action", action).eq("date", date)
      )
      .first();

    return entry?.count ?? 0;
  },
});

// Increment usage count (upsert pattern)
export const increment = internalMutation({
  args: {
    userId: v.string(),
    action: v.string(),
    date: v.string(),
  },
  handler: async (ctx, { userId, action, date }) => {
    const existing = await ctx.db
      .query("usageTracking")
      .withIndex("by_userId_action_date", (q) =>
        q.eq("userId", userId).eq("action", action).eq("date", date)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, { count: existing.count + 1 });
    } else {
      await ctx.db.insert("usageTracking", {
        userId,
        action,
        date,
        count: 1,
      });
    }
  },
});

/** Uses one unit if the day's limit allows it. One step, so parallel calls cannot pass it. */
export const consume = internalMutation({
  args: { userId: v.string(), action: v.string(), limit: v.number() },
  handler: async (ctx, { userId, action, limit }): Promise<boolean> => {
    const date = utcDay();
    const row = await ctx.db
      .query("usageTracking")
      .withIndex("by_userId_action_date", (q) =>
        q.eq("userId", userId).eq("action", action).eq("date", date)
      )
      .first();
    if ((row?.count ?? 0) >= limit) return false;
    if (row) await ctx.db.patch(row._id, { count: row.count + 1 });
    else await ctx.db.insert("usageTracking", { userId, action, date, count: 1 });
    return true;
  },
});

// ---------------------------------------------------------------------------
// Guest summary budget
// ---------------------------------------------------------------------------
//
// A guest has no account, so the only server-side quota there used to be was
// an in-memory per-IP limiter in the Next.js route — reset on every cold
// start, per serverless instance. Anyone could script /api/summarize with
// distinct video IDs and spend the Anthropic budget.
//
// This is the persistent version. Two caps, checked and incremented in one
// mutation — Convex mutations are serializable transactions, so two concurrent
// guests cannot both pass on the last unit:
// - per IP per UTC day, the same number the client already promises a guest;
// - all guests together per UTC day, a circuit breaker for IP rotation.
//
// The caps live here, not in the caller's args: whoever enforces a limit owns
// its value, and `convex/` may not import from `src/`. The per-IP figure
// mirrors `GUEST_MAX_SUMMARIES` (src/lib/config/popular-creators.ts);
// `tests/convex/guestBudget.test.ts` fails if the two drift apart.
//
// The IP never reaches Convex: the route sends a keyed hash of it
// (`src/lib/guest-budget.ts`), stored as `guest:ip:<hash>`.

export const GUEST_SUMMARIZE_ACTION = "guest-summarize";
export const GUEST_DAILY_LIMIT_PER_IP = 20;
export const GUEST_DAILY_LIMIT_TOTAL = 40; // about $5 a day at worst
export const GUEST_ALL_USER_ID = "guest:all";

const IP_HASH_REGEX = /^[0-9a-f]{16,64}$/;

export type GuestBudgetResult =
  | { allowed: true }
  | { allowed: false; reason: "ip" | "global"; limit: number };

/** UTC calendar day, `YYYY-MM-DD` — the `date` column's format. */
export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export const consumeGuestSummary = mutation({
  args: { ipHash: v.string(), secret: v.string() },
  handler: async (ctx, { ipHash, secret }): Promise<GuestBudgetResult> => {
    requireInternalSecret(secret);
    // A raw IP would match neither shape; refusing it keeps one out of the table.
    if (!IP_HASH_REGEX.test(ipHash)) {
      throw new ConvexError("ipHash must be a lowercase hex digest");
    }

    const date = utcDay();
    const find = (userId: string) =>
      ctx.db
        .query("usageTracking")
        .withIndex("by_userId_action_date", (q) =>
          q.eq("userId", userId).eq("action", GUEST_SUMMARIZE_ACTION).eq("date", date)
        )
        .first();

    const ipRow = await find(`guest:ip:${ipHash}`);
    if ((ipRow?.count ?? 0) >= GUEST_DAILY_LIMIT_PER_IP) {
      return { allowed: false, reason: "ip", limit: GUEST_DAILY_LIMIT_PER_IP };
    }

    const allRow = await find(GUEST_ALL_USER_ID);
    if ((allRow?.count ?? 0) >= GUEST_DAILY_LIMIT_TOTAL) {
      return { allowed: false, reason: "global", limit: GUEST_DAILY_LIMIT_TOTAL };
    }

    // Both caps pass: spend one unit on each, in the same transaction.
    for (const [row, userId] of [
      [ipRow, `guest:ip:${ipHash}`],
      [allRow, GUEST_ALL_USER_ID],
    ] as const) {
      if (row) {
        await ctx.db.patch(row._id, { count: row.count + 1 });
      } else {
        await ctx.db.insert("usageTracking", {
          userId,
          action: GUEST_SUMMARIZE_ACTION,
          date,
          count: 1,
        });
      }
    }

    return { allowed: true };
  },
});

// ---------------------------------------------------------------------------
// Summaries of a signed-in user
// ---------------------------------------------------------------------------
//
// Counted before the paid work starts, checked in the same transaction, like
// the guest budget above. Counting at the end missed every summary closed
// before its end, and let parallel requests share the last unit. The route
// gives the unit back when nothing was paid to the model.

export const SHORT_SUMMARIZE_ACTION = "short-summarize";

export type SummaryBudgetResult =
  | { allowed: true }
  | { allowed: false; reason: "total" | "shorts"; limit: number };

const summaryUnit = {
  userId: v.string(),
  /** Under 60 seconds: not one of the 50, but limited per day. */
  short: v.boolean(),
  secret: v.string(),
};

async function findProfile(ctx: MutationCtx, userId: string) {
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .first();
  if (!profile) throw new ConvexError("User profile not found");
  return profile;
}

const findShorts = (ctx: MutationCtx, userId: string, date: string) =>
  ctx.db
    .query("usageTracking")
    .withIndex("by_userId_action_date", (q) =>
      q.eq("userId", userId).eq("action", SHORT_SUMMARIZE_ACTION).eq("date", date)
    )
    .first();

export const consumeSummary = mutation({
  // `limited` comes from the route: the owner has no limit, whatever their plan.
  args: { ...summaryUnit, limited: v.boolean() },
  handler: async (ctx, { userId, short, limited, secret }): Promise<SummaryBudgetResult> => {
    requireInternalSecret(secret);

    if (short) {
      const date = utcDay();
      const row = await findShorts(ctx, userId, date);
      const used = row?.count ?? 0;
      if (limited && used >= FREE_SHORTS_PER_DAY) {
        return { allowed: false, reason: "shorts", limit: FREE_SHORTS_PER_DAY };
      }
      if (row) await ctx.db.patch(row._id, { count: used + 1 });
      else await ctx.db.insert("usageTracking", { userId, action: SHORT_SUMMARIZE_ACTION, date, count: 1 });
      return { allowed: true };
    }

    const profile = await findProfile(ctx, userId);
    if (limited && profile.summaryCount >= FREE_MAX_SUMMARIES) {
      return { allowed: false, reason: "total", limit: FREE_MAX_SUMMARIES };
    }
    await ctx.db.patch(profile._id, { summaryCount: profile.summaryCount + 1 });
    return { allowed: true };
  },
});

export const giveBackSummary = mutation({
  args: summaryUnit,
  handler: async (ctx, { userId, short, secret }) => {
    requireInternalSecret(secret);

    if (short) {
      // None when midnight UTC passed in between: the new day starts full.
      const row = await findShorts(ctx, userId, utcDay());
      if (row && row.count > 0) await ctx.db.patch(row._id, { count: row.count - 1 });
      return;
    }
    const profile = await findProfile(ctx, userId);
    if (profile.summaryCount > 0) {
      await ctx.db.patch(profile._id, { summaryCount: profile.summaryCount - 1 });
    }
  },
});
