import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { creatorLimitFor } from "./tierLimits";

export type Follow = Doc<"followedCreators"> & { paused: boolean };

/**
 * Everyone an account follows, oldest first, with the ones its plan no longer
 * covers marked `paused`: we pay for none of their new videos, and the daily
 * email leaves them out.
 *
 * Only an account that left a larger plan has some, because `creators.follow`
 * refuses to go past the limit. The first ones followed stay active, so
 * unfollowing one of them brings back the oldest paused one. Nothing is
 * deleted or stored: going back to the larger plan is enough to undo it.
 */
export async function followsWithPause(ctx: QueryCtx, userId: string): Promise<Follow[]> {
  const follows = await ctx.db
    .query("followedCreators")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();
  // Same count as `creators.follow`: the popular ones do not use a place.
  const custom = follows.filter((f) => !f.isPopular);

  // No plan pauses this few: spares the crons one read for each account.
  if (custom.length <= creatorLimitFor("free")) return follows.map((f) => ({ ...f, paused: false }));

  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .first();
  const paused = new Set(custom.slice(creatorLimitFor(profile?.tier)).map((f) => f._id));
  return follows.map((f) => ({ ...f, paused: paused.has(f._id) }));
}
