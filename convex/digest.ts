import { query, mutation, internalQuery, internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth, getAuthUserId, requireInternalSecret } from "./lib/auth";

// Get digest preferences for the authenticated user
export const getPreferences = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    return ctx.db
      .query("digestPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
  },
});

// Set digest preferences (upsert)
export const setPreferences = mutation({
  args: {
    enabled: v.boolean(),
    sendHour: v.number(),
    timezone: v.string(),
    digestIncludeUntagged: v.optional(v.boolean()),
  },
  handler: async (ctx, { enabled, sendHour, timezone, digestIncludeUntagged }) => {
    const userId = await requireAuth(ctx);

    const existing = await ctx.db
      .query("digestPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    const data = {
      userId,
      enabled,
      sendHour,
      timezone,
      digestIncludeUntagged: digestIncludeUntagged ?? true,
    };

    if (existing) {
      await ctx.db.patch(existing._id, data);
      return existing._id;
    } else {
      return ctx.db.insert("digestPreferences", data);
    }
  },
});

// Disable digest (internal — called by crons and internal actions)
export const disable = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const prefs = await ctx.db
      .query("digestPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (prefs) {
      await ctx.db.patch(prefs._id, { enabled: false });
    }
  },
});

// Disable digest by userId (called server-side by the unsubscribe API route
// after HMAC verification). Trusted-backend only — guarded by the shared
// internal secret; the HMAC alone is bypassable by calling Convex directly.
export const disableByUserId = mutation({
  args: { userId: v.string(), secret: v.string() },
  handler: async (ctx, { userId, secret }) => {
    requireInternalSecret(secret);

    const prefs = await ctx.db
      .query("digestPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (prefs) {
      await ctx.db.patch(prefs._id, { enabled: false });
    }
  },
});

// Internal: get all enabled digest preferences (for cron)
export const getEnabledPreferences = internalQuery({
  handler: async (ctx) => {
    return ctx.db
      .query("digestPreferences")
      .withIndex("by_enabled", (q) => q.eq("enabled", true))
      .collect();
  },
});

// Internal: log a sent digest (anti-duplicate)
export const logSent = internalMutation({
  args: {
    userId: v.string(),
    videoCount: v.number(),
    videoIds: v.array(v.string()),
  },
  handler: async (ctx, { userId, videoCount, videoIds }) => {
    await ctx.db.insert("digestSentLog", {
      userId,
      sentAt: Date.now(),
      videoCount,
      videoIds,
    });
  },
});

// Internal: check if digest was already sent recently (anti-duplicate)
export const wasRecentlySent = internalQuery({
  args: {
    userId: v.string(),
    sinceMs: v.number(),
  },
  handler: async (ctx, { userId, sinceMs }) => {
    const cutoff = Date.now() - sinceMs;
    const recent = await ctx.db
      .query("digestSentLog")
      .withIndex("by_userId_sentAt", (q) =>
        q.eq("userId", userId).gte("sentAt", cutoff)
      )
      .first();

    return recent !== null;
  },
});

