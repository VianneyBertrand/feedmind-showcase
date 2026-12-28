'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useQuery, useConvex, useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { toast } from 'sonner';
import { useTranslation } from '@/lib/i18n';
import type { SummaryState } from '../../convex/lib/summaryState';

export interface FeedVideo {
  id: string;
  channel_id: string;
  video_id: string;
  title: string;
  published_at: string | null;
  thumbnail_url: string | null;
  type: string | null;
  channel_name: string;
  channel_thumbnail: string | null;
  tag_name: string | null;
  status: 'new' | 'later' | 'ignored' | 'summarized';
  is_favorite: boolean;
  takeaway: string | null;
  /** Reading time of the full summary, or null while there is none. */
  reading_minutes: number | null;
  /** Length of the video, or null when YouTube has not given it yet. */
  duration_seconds: number | null;
  /** What the tile says of the summary, see `convex/lib/summaryState.ts`. */
  summary_state: SummaryState;
}

export type FeedAction = 'later' | 'ignore' | 'summarize' | 'reset' | 'favorite';

export function mapVideo(doc: Record<string, unknown>): FeedVideo {
  return {
    id: doc._id as string,
    channel_id: doc.channelId as string,
    video_id: doc.videoId as string,
    title: doc.title as string,
    published_at: (doc.publishedAt as string) ?? null,
    thumbnail_url: (doc.thumbnailUrl as string) ?? null,
    type: (doc.type as string) ?? null,
    channel_name: (doc.channelName as string) ?? '',
    channel_thumbnail: (doc.channelThumbnail as string) ?? null,
    tag_name: (doc.tagName as string) ?? null,
    status: (doc.status as FeedVideo['status']) ?? 'new',
    is_favorite: (doc.isFavorite as boolean) ?? false,
    takeaway: (doc.takeaway as string) ?? null,
    reading_minutes: (doc.readingMinutes as number) ?? null,
    duration_seconds: (doc.durationSeconds as number) ?? null,
    summary_state: (doc.summaryState as FeedVideo['summary_state']) ?? 'processing',
  };
}

const INITIAL_LIMIT = 20;

export function useFeed({ creatorFilter, favoritesOnly }: { creatorFilter: string | null; favoritesOnly: boolean }) {
  const { t } = useTranslation();
  const convex = useConvex();
  const setActionMutation = useMutation(api.feedStatus.setAction);

  const [extraVideos, setExtraVideos] = useState<FeedVideo[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lastGoodVideos, setLastGoodVideos] = useState<FeedVideo[]>([]);
  const [lastGoodHasMore, setLastGoodHasMore] = useState(false);

  const nextCursorRef = useRef<string | null>(null);

  const queryArgs = useMemo(
    () => ({
      limit: INITIAL_LIMIT,
      channelId: creatorFilter || undefined,
      favoritesOnly: favoritesOnly || undefined,
    }),
    [creatorFilter, favoritesOnly]
  );

  // Reactive feed query — auto-updates when cron inserts new videos
  const feedResult = useQuery(api.feed.get, queryArgs);

  // The result now on screen. Until it is the current one, the videos are the previous view's.
  const [shownResult, setShownResult] = useState<typeof feedResult>(undefined);

  // Changing a filter invalidates the accumulated pages: the extra pages and
  // the cursor belong to the previous filter. The last good videos stay on
  // screen until the new ones arrive. Declared before the effect that stores a
  // result: one already in Convex's cache arrives in this same render.
  useEffect(() => {
    setExtraVideos([]);
    nextCursorRef.current = null;
  }, [creatorFilter, favoritesOnly]);

  // When feedResult arrives, update the "last good" state
  useEffect(() => {
    if (feedResult) {
      const mapped = feedResult.videos.map(mapVideo);
      setLastGoodVideos(mapped);
      setLastGoodHasMore(feedResult.hasMore);
      nextCursorRef.current = feedResult.nextCursor;
      setExtraVideos([]);
      setShownResult(feedResult);
    }
  }, [feedResult]);

  // Combined: last good first page + extra pages from loadMore
  const videos = useMemo(() => {
    if (extraVideos.length === 0) return lastGoodVideos;
    const existingIds = new Set(lastGoodVideos.map((v) => v.video_id));
    const deduped = extraVideos.filter((v) => !existingIds.has(v.video_id));
    return [...lastGoodVideos, ...deduped];
  }, [lastGoodVideos, extraVideos]);

  // An empty list means "nothing here" only once this view has answered: the
  // empty favorites used to pass for an empty feed on the way back to it.
  const loading = feedResult === undefined || feedResult !== shownResult;
  const hasMore = lastGoodHasMore;

  // Load more — imperative pagination
  const loadMore = useCallback(async () => {
    if (!nextCursorRef.current || !hasMore || loadingMore) return;
    setLoadingMore(true);

    try {
      const result = await convex.query(api.feed.get, {
        cursor: nextCursorRef.current,
        limit: INITIAL_LIMIT,
          channelId: creatorFilter || undefined,
        favoritesOnly: favoritesOnly || undefined,
      });

      const mapped = result.videos.map(mapVideo);
      setExtraVideos((prev) => {
        const existingIds = new Set(prev.map((v) => v.video_id));
        const newVideos = mapped.filter((v) => !existingIds.has(v.video_id));
        return [...prev, ...newVideos];
      });

      nextCursorRef.current = result.nextCursor;
      setLastGoodHasMore(result.hasMore);
    } catch (err) {
      // The cursor is left untouched so the next load-more retries the same
      // page. Without the toast a failed page looked like the end of the feed.
      console.error('[useFeed] Loading more videos failed:', err);
      toast.error(t('errors.loadMore'));
    } finally {
      setLoadingMore(false);
    }
    // creatorFilter is read inside this callback (the channelId arg above), so
    // it must be a dependency: without it, page 2 paginates with whichever
    // creator filter was active when the callback was last created.
  }, [convex, hasMore, loadingMore, creatorFilter, favoritesOnly, t]);

  const performAction = useCallback(
    async (videoId: string, action: FeedAction): Promise<boolean> => {
      try {
        await setActionMutation({ videoId, action });
        return true;
      } catch (err) {
        // Callers ignore the returned false (the heart simply did not change),
        // so the failure is said here, once, for every action.
        console.error(`[useFeed] Feed action "${action}" failed:`, err);
        toast.error(t('errors.feedAction'));
        return false;
      }
    },
    [setActionMutation, t]
  );

  return {
    videos, loading, loadingMore, hasMore,
    loadMore,
    performAction,
  };
}
