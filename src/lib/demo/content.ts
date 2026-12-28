import { buildFrozenFeed, type FrozenCreator, type FrozenFeed, type VideoSeed } from '@/lib/feed/frozen';
import data from './content.data.json';

/**
 * Everything `/demo` shows: well-known creators, a few of their real videos, and
 * a summary of each. The landing page shows some of these videos too
 * (`landing-fixtures.ts`). It is a shop window, so it is chosen and frozen: no
 * database, no scheduled job, no AI call. The days are not the real ones, a
 * video always came out today or yesterday.
 *
 * The sidebar, the chips and the feed all read this one list, so they cannot
 * disagree. The summaries follow the format of `convex/lib/summarize.ts` and
 * were written from the transcripts of the videos: never add one from a title.
 */
interface DemoContent {
  creators: FrozenCreator[];
  videos: VideoSeed[];
}

const content = data as Record<'fr' | 'en', DemoContent>;

export function getDemoContentCreators(locale: 'fr' | 'en'): FrozenCreator[] {
  return content[locale].creators;
}

export function getDemoFeed(locale: 'fr' | 'en'): FrozenFeed {
  return buildFrozenFeed(content[locale].videos, content[locale].creators);
}
