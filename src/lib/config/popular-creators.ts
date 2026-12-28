import { getDemoCreatorSeeds } from '../../../convex/lib/demoChannels';
import { CREATOR_LIMITS } from '../../../convex/lib/tierLimits';

export interface PopularCreator {
  channel_id: string;
  channel_name: string;
  channel_thumbnail: string | null;
}

/**
 * The creators the app suggests, French ones in French and English ones
 * otherwise. Their videos are always in the database, unlike those of the other
 * creators of the demo: see `convex/lib/demoChannels.ts`, which holds the list.
 */
export function getDemoCreators(locale: 'fr' | 'en'): PopularCreator[] {
  return getDemoCreatorSeeds(locale).map((c) => ({
    channel_id: c.channelId,
    channel_name: c.channelName,
    channel_thumbnail: c.channelThumbnail,
  }));
}

/** Maximum number of creators a free user can follow */
export const FREE_MAX_CREATORS = CREATOR_LIMITS.free;

/** Maximum number of summaries for guest users (client-side localStorage) */
export const GUEST_MAX_SUMMARIES = 20;
