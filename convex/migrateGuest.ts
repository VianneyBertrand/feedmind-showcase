import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { requireAuth } from "./lib/auth";
import { getDemoCreatorSeeds } from "./lib/demoChannels";

// ---------------------------------------------------------------------------
// Default tags seeded for brand-new users
// ---------------------------------------------------------------------------

const GUEST_TAGS = [
  { name: "Tech", position: 0 },
  { name: "News", position: 1 },
  { name: "Entertainment", position: 2 },
] as const;

// ---------------------------------------------------------------------------
// Mutation: migrate guest localStorage data into Convex after sign-in.
// It takes no creator: only `creators.follow`, which has a limit, adds one of
// the user's choice.
// ---------------------------------------------------------------------------

export const run = mutation({
  args: {
    feedStatuses: v.record(v.string(), v.string()),
    // UI locale of the visitor, used to pick the demo creators to seed for a
    // brand-new account (FR → francophone list, EN → anglophone). The Convex
    // backend has no i18n context, so the front resolves and passes it.
    // Defaults to "en" for backward compatibility when the arg is absent.
    locale: v.optional(v.union(v.literal("fr"), v.literal("en"))),
  },
  handler: async (ctx, { feedStatuses, locale }) => {
    const userId = await requireAuth(ctx);

    let statusesCount = 0;

    // ----- Upsert feed statuses -----
    for (const [videoId, status] of Object.entries(feedStatuses)) {
      const existing = await ctx.db
        .query("userFeedStatus")
        .withIndex("by_userId_videoId", (q) =>
          q.eq("userId", userId).eq("videoId", videoId)
        )
        .first();
      if (existing) {
        await ctx.db.patch(existing._id, { status });
      } else {
        await ctx.db.insert("userFeedStatus", {
          userId,
          videoId,
          status,
          isFavorite: false,
        });
      }
      statusesCount++;
    }

    // ----- Seed tags for brand-new users only -----
    const existingTags = await ctx.db
      .query("creatorTags")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();

    const tagNameToId: Record<string, Id<"creatorTags">> = {};

    if (existingTags.length === 0) {
      for (const t of GUEST_TAGS) {
        const id = await ctx.db.insert("creatorTags", {
          userId,
          name: t.name,
          position: t.position,
          digestIncluded: true,
        });
        tagNameToId[t.name] = id;
      }
    } else {
      for (const t of existingTags) {
        tagNameToId[t.name] = t._id;
      }
    }

    // ----- Seed popular creators for brand-new users only -----
    const followsSomeone = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (!followsSomeone) {
      for (const pc of getDemoCreatorSeeds(locale ?? "en")) {
        await ctx.db.insert("followedCreators", {
          userId,
          channelId: pc.channelId,
          channelName: pc.channelName,
          channelThumbnail: pc.channelThumbnail,
          isPopular: true,
          tagId: tagNameToId[pc.tag],
        });
      }
    }

    return { statuses: statusesCount };
  },
});
