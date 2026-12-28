// Internal-only: the search cache is read and written by `creators.search`,
// which is a Convex action and therefore uses the `*Internal` variants. The
// public `query`/`mutation` twins existed only by symmetry and let anyone
// write attacker-controlled JSON under any query key — they are gone.
import { internalQuery, internalMutation } from "../_generated/server";
import { v } from "convex/values";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase();
}

/** The row that holds the results of a creator search. */
export function channelSearchKey(search: string): string {
  return normalizeQuery(`channel:${search.trim()}`);
}

// Internal versions for use from actions
export const getInternal = internalQuery({
  args: { query: v.string() },
  handler: async (ctx, { query: rawQuery }) => {
    const normalized = normalizeQuery(rawQuery);
    const entry = await ctx.db
      .query("searchCache")
      .withIndex("by_query", (q) => q.eq("query", normalized))
      .first();

    if (!entry) return null;
    if (entry.expiresAt < Date.now()) return null;

    return entry.results;
  },
});

export const setInternal = internalMutation({
  args: {
    query: v.string(),
    results: v.any(),
  },
  handler: async (ctx, { query: rawQuery, results }) => {
    const normalized = normalizeQuery(rawQuery);
    const now = Date.now();

    const existing = await ctx.db
      .query("searchCache")
      .withIndex("by_query", (q) => q.eq("query", normalized))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        results,
        expiresAt: now + TWENTY_FOUR_HOURS_MS,
      });
    } else {
      await ctx.db.insert("searchCache", {
        query: normalized,
        results,
        expiresAt: now + TWENTY_FOUR_HOURS_MS,
      });
    }
  },
});

export const cleanupExpired = internalMutation({
  handler: async (ctx) => {
    // A day after they expire: a page still open may follow a creator from one.
    const before = Date.now() - TWENTY_FOUR_HOURS_MS;
    let deleted = 0;

    const expired = await ctx.db
      .query("searchCache")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", before))
      .take(500);

    for (const entry of expired) {
      await ctx.db.delete(entry._id);
      deleted++;
    }

    return deleted;
  },
});
