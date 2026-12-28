'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';
import { CONFIRM_OTHER_ACCOUNT } from '../../../emails/confirm-link';
import { useFeed, type FeedAction } from '@/hooks/useFeed';
import { useCreators } from '@/hooks/useCreators';
import { useFeedView } from '@/hooks/useFeedView';
import { useSemanticSearch } from '@/hooks/useSemanticSearch';
import { computeSearchActionPatch } from '@/lib/feed/searchResultPatch';
import FeedEmptyState from '@/components/feed/FeedEmptyState';
import { FeedView } from '@/components/feed/FeedView';
import { SearchResults } from '@/components/feed/SearchResults';

/** A confirmation link that did not work comes back here with `?error=`. */
function useConfirmLinkError() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const error = useSearchParams().get('error');
  const waiting = user?.emailVerified === false;

  useEffect(() => {
    if (!error) return;
    if (error === CONFIRM_OTHER_ACCOUNT) toast.error(t('auth.confirmOtherAccount'), { id: 'confirm' });
    else if (waiting) toast.error(t('auth.confirmExpired'), { id: 'confirm' });
  }, [error, waiting, t]);
}

/** Stripe comes back here once a plan is paid for or changed. */
function usePlanConfirmed() {
  const { t } = useTranslation();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('checkout') !== 'success') return;
    // A tick later: on a full load the page runs before the toaster listens.
    const timer = setTimeout(() => {
      toast.success(t('auth.planConfirmed'), { id: 'checkout', duration: 10_000 });
      // Said once: not again on a reload or a change of language.
      url.searchParams.delete('checkout');
      // `null`, so that Next's router learns the new address too.
      window.history.replaceState(null, '', url);
    });
    return () => clearTimeout(timer);
  }, [t]);
}

/** The signed-in feed. What it shows comes from the address: see `useFeedView`. */
export default function AuthFeedClient() {
  const view = useFeedView();
  useConfirmLinkError();
  usePlanConfirmed();
  return view.kind === 'search' ? <SearchView /> : <VideosView />;
}

function VideosView() {
  const view = useFeedView();
  const { creators } = useCreators();
  const favoritesOnly = view.kind === 'favorites';
  const creatorFilter = view.kind === 'creator' ? view.channelId : null;
  const { videos, loading, loadingMore, hasMore, loadMore, performAction } = useFeed({ creatorFilter, favoritesOnly });

  const observerTarget = useRef<HTMLDivElement>(null);

  const handleObserver = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      if (entries[0].isIntersecting && hasMore && !loading) loadMore();
    },
    [hasMore, loading, loadMore]
  );

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;
    const observer = new IntersectionObserver(handleObserver, {
      // Well ahead of the end: a page can add videos to the day on screen, and
      // its total must be settled before it is reached.
      rootMargin: '1200px',
      threshold: 0.1,
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [handleObserver]);

  if (!loading && videos.length === 0) return <FeedEmptyState view={view} />;

  return (
    <FeedView
      view={view}
      videos={videos}
      creators={creators}
      loadingMore={loadingMore}
      onAction={performAction}
      endRef={observerTarget}
    />
  );
}

function SearchView() {
  // The view only borrows the feed's action: a favorite set from a result.
  const { performAction } = useFeed({ creatorFilter: null, favoritesOnly: false });
  const search = useSemanticSearch();
  const { results, patchResult } = search;

  // Search results are local (non-reactive) state, unlike the feed's useQuery:
  // nothing re-fetches them after a mutation. A successful action also patches
  // the local row, mirroring what convex/feedStatus.ts's setAction does.
  const handleAction = useCallback(
    async (videoId: string, action: FeedAction): Promise<boolean> => {
      const ok = await performAction(videoId, action);
      if (ok) patchResult(videoId, computeSearchActionPatch(action, results.find((v) => v.video_id === videoId)));
      return ok;
    },
    [performAction, patchResult, results]
  );

  return <SearchResults {...search} onAction={handleAction} />;
}
