'use client';

import { useMemo } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * What the feed is showing, kept in the address.
 *
 * One view at a time, by construction: a creator and the favorites used to be
 * two states that combined silently. In the address, the back button works, a
 * reload stays put, and the sidebar can open a view from any page.
 */
export type FeedView =
  | { kind: 'all' }
  | { kind: 'favorites' }
  | { kind: 'search' }
  | { kind: 'creator'; channelId: string };

export function feedHref(view: FeedView, base = '/'): string {
  if (view.kind === 'all') return base;
  if (view.kind === 'creator') return `${base}?creator=${encodeURIComponent(view.channelId)}`;
  return `${base}?view=${view.kind}`;
}

export function useFeedView(): FeedView {
  const params = useSearchParams();
  const channelId = params.get('creator');
  const view = params.get('view');
  return useMemo(() => {
    if (channelId) return { kind: 'creator', channelId };
    if (view === 'favorites' || view === 'search') return { kind: view };
    return { kind: 'all' };
  }, [channelId, view]);
}
