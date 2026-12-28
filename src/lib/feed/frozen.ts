import type { FeedVideo } from '@/hooks/useFeed';
import type { Summary } from '@/types';
import { readingMinutes } from '../../../convex/lib/readingTime';

/**
 * Real videos kept in a JSON file and shown as if they had just come out: the
 * demo, the landing page, its clips and the digest preview.
 *
 * Dates are relative: the tiles say "3 h ago" and group by calendar day, so a
 * frozen date would soon file everything under an old one.
 */

type Published = { hoursAgo: number } | { yesterdayAt: string };

export interface VideoSeed {
  videoId: string;
  channelId: string;
  title: string;
  takeaway: string;
  /** Full markdown summary, without the takeaway. */
  content: string;
  durationSeconds: number;
  published: Published;
}

export interface FrozenCreator {
  channel_id: string;
  channel_name: string;
  channel_thumbnail: string | null;
}

export interface FrozenFeed {
  videos: FeedVideo[];
  /** Full summary per video id: every tile opens its own. */
  summaries: Record<string, Summary>;
}

function publishedAt(published: Published): string {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if ('hoursAgo' in published) {
    // Never before midnight: at 2 a.m., "9 h ago" would be yesterday's video.
    const at = Math.max(midnight.getTime(), now.getTime() - published.hoursAgo * 3_600_000);
    return new Date(at).toISOString();
  }
  const [h, m] = published.yesterdayAt.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, h, m).toISOString();
}

export function buildFrozenFeed(
  seeds: VideoSeed[],
  creators: FrozenCreator[],
): FrozenFeed {
  const byId = new Map(creators.map((c) => [c.channel_id, c]));
  const generatedAt = new Date().toISOString();

  return {
    videos: seeds.map((seed) => {
      const creator = byId.get(seed.channelId);
      return {
        id: seed.videoId,
        channel_id: seed.channelId,
        video_id: seed.videoId,
        title: seed.title,
        published_at: publishedAt(seed.published),
        // Sharper than `hqdefault`, but YouTube does not have it for every video: check.
        thumbnail_url: `https://i.ytimg.com/vi/${seed.videoId}/hq720.jpg`,
        type: null,
        channel_name: creator?.channel_name ?? '',
        channel_thumbnail: creator?.channel_thumbnail ?? null,
        tag_name: null,
        status: 'new',
        is_favorite: false,
        takeaway: seed.takeaway,
        reading_minutes: readingMinutes(seed.content),
        duration_seconds: seed.durationSeconds,
        summary_state: 'ready',
      };
    }),
    summaries: Object.fromEntries(
      seeds.map((seed) => [
        seed.videoId,
        {
          videoId: seed.videoId,
          format: 'combined',
          depth: 'rapide',
          content: seed.content,
          tldr: seed.takeaway,
          generatedAt,
        } satisfies Summary,
      ]),
    ),
  };
}
