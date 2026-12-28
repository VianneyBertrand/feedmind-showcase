import type { QueryCtx } from "../_generated/server";
import { components } from "../_generated/api";
import { DEMO_CHANNEL_IDS } from "./demoChannels";
import { followsWithPause } from "./planChannels";

const USERS_PER_PAGE = 200;

/**
 * The channels whose new videos we pay to summarize: the ones a new account starts with, and those
 * followed by at least one account whose email is checked, within the number its
 * plan covers (`planChannels.ts`). A script can create accounts at will, so an
 * unchecked one must not add to the bill.
 *
 * The videos of the other channels still reach the feed. They stay "pending",
 * and `retrySummarize` picks them up once a follower confirms their address or
 * takes a larger plan.
 *
 * Starts from the checked accounts, not from the follows: one lookup for each
 * follower would let a crowd of fake accounts stop the crons for everyone.
 */
export async function verifiedChannelIds(ctx: QueryCtx): Promise<Set<string>> {
  const channels = new Set<string>(DEMO_CHANNEL_IDS);
  let cursor: string | null = null;
  let done = false;
  while (!done) {
    const users: { page: { _id: string }[]; isDone: boolean; continueCursor: string } =
      await ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: "user",
        where: [{ field: "emailVerified", value: true }],
        paginationOpts: { cursor, numItems: USERS_PER_PAGE },
      });
    for (const { _id } of users.page) {
      for (const { channelId, paused } of await followsWithPause(ctx, _id)) {
        if (!paused) channels.add(channelId);
      }
    }
    cursor = users.continueCursor;
    done = users.isDone;
  }
  return channels;
}
