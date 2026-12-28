/**
 * How many creators a tier may follow: the only copy of these numbers.
 *
 * They used to live in five places. `convex/creators.ts` enforced 3 and 20,
 * while the two "add a creator" panels of the feed only knew about 3: a Pro
 * user at 20 clicked "Follow", the server refused, and nothing was said.
 *
 * Lives in `convex/lib/` because Convex cannot import from `src/`, while the
 * reverse is allowed. Keep it free of imports from `src/`.
 */
export type Tier = "free" | "pro" | "premium";

/** Custom creators only: popular creators do not count. */
export const CREATOR_LIMITS: Record<Tier, number> = {
  free: 3,
  pro: 20,
  premium: Infinity,
};

/** An unknown or missing tier gets the free limit: a bad value never grants. */
export function creatorLimitFor(tier: string | null | undefined): number {
  return CREATOR_LIMITS[tier as Tier] ?? CREATOR_LIMITS.free;
}

/** New summaries of a free account, for good. */
export const FREE_MAX_SUMMARIES = 50;

/**
 * Videos under 60 seconds do not use one of those, but they cost money too: a
 * free account gets this many new ones a day.
 */
export const FREE_SHORTS_PER_DAY = 10;
