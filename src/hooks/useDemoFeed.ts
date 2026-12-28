'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { getDemoFeed } from '@/lib/demo/content';
import { getGuestFeedStatuses, setGuestFeedStatus } from '@/lib/guest/storage';
import { useTranslation } from '@/lib/i18n';
import type { FeedAction } from './useFeed';

const never = () => () => {};

/**
 * The frozen feed of the demo, with the summaries this visitor already opened.
 *
 * `null` until the page runs in the browser: "today", the hours and what was
 * read all depend on the visitor's own clock and storage.
 */
export function useDemoFeed() {
  const { locale } = useTranslation();
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const [readCount, setReadCount] = useState(0);

  const frozen = useMemo(() => (inBrowser ? getDemoFeed(locale) : null), [inBrowser, locale]);
  const feed = useMemo(() => {
    if (!frozen) return null;
    const statuses = getGuestFeedStatuses();
    return { ...frozen, videos: frozen.videos.map((v) => ({ ...v, status: statuses[v.video_id] ?? v.status })) };
    // `readCount` stands for the storage, which React cannot watch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frozen, readCount]);

  const performAction = useCallback(async (videoId: string, action: FeedAction): Promise<boolean> => {
    if (action !== 'summarize') return false; // a visitor can only read
    setGuestFeedStatus(videoId, 'summarized');
    setReadCount((n) => n + 1);
    return true;
  }, []);

  return { feed, performAction };
}
