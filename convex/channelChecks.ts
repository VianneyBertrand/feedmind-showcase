import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * How the last look for new videos went, one row per channel. Without it, a
 * channel nobody can read looks the same as a channel with nothing new.
 */

/**
 * Starts a run: forgets the channels nobody follows any more, and gives the
 * others back, those that waited longest for a backup read first. That way its
 * limit never leaves out the same ones, nor lets dead channels take every turn.
 */
export const startRun = internalMutation({
  args: { channelIds: v.array(v.string()) },
  handler: async (ctx, { channelIds }): Promise<string[]> => {
    const followed = new Set(channelIds);
    const lastBackup = new Map<string, number>();
    for (const row of await ctx.db.query("channelChecks").collect()) {
      if (followed.has(row.channelId)) lastBackup.set(row.channelId, row.lastBackupAt ?? 0);
      else await ctx.db.delete(row._id);
    }
    const turn = (channelId: string) => lastBackup.get(channelId) ?? 0;
    return [...channelIds].sort((a, b) => turn(a) - turn(b));
  },
});

/** Writes the result of a check. `source` is absent when the channel was not read. */
export const record = internalMutation({
  args: {
    channelId: v.string(),
    source: v.optional(v.union(v.literal("rss"), v.literal("api"))),
    error: v.optional(v.string()),
    usedBackup: v.boolean(),
  },
  handler: async (ctx, { channelId, source, error, usedBackup }) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("channelChecks")
      .withIndex("by_channelId", (q) => q.eq("channelId", channelId))
      .first();
    const result = {
      channelId,
      checkedAt: now,
      lastSuccessAt: source ? now : existing?.lastSuccessAt,
      lastBackupAt: usedBackup ? now : existing?.lastBackupAt,
      source,
      error,
    };
    if (existing) await ctx.db.replace(existing._id, result);
    else await ctx.db.insert("channelChecks", result);
  },
});
