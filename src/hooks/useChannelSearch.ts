'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useAction } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../../convex/_generated/api';
import { SEARCH_LIMIT } from '../../convex/lib/errors';
import type { YouTubeChannelResult } from '@/types/youtube';

/** Which words to say; the screen has them in both languages. */
export type ChannelSearchError = 'limit' | 'failed';

export function useChannelSearch() {
  const [channels, setChannels] = useState<YouTubeChannelResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<ChannelSearchError | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Answers come back in any order: only the one for the words on screen counts.
  const latestRef = useRef(0);
  const searchAction = useAction(api.creators.search);

  // A search not sent yet is not sent once the page is left: it would be counted.
  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const clearResults = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    latestRef.current++;
    setChannels([]);
    setError(null);
    setIsSearching(false);
  }, []);

  const search = useCallback(
    (query: string) => {
      const words = query.trim();
      if (!words) return clearResults();

      if (debounceRef.current) clearTimeout(debounceRef.current);
      const request = ++latestRef.current;
      // From the first letter: during the delay, nothing has been looked for,
      // and the screen must not say that nothing was found.
      setIsSearching(true);
      setError(null);

      debounceRef.current = setTimeout(async () => {
        try {
          const { channels: found } = await searchAction({ query: words });
          if (request !== latestRef.current) return;
          setChannels(found.map((ch) => ({ ...ch, thumbnailUrl: ch.thumbnailUrl ?? '', search: words })));
        } catch (err) {
          if (request !== latestRef.current) return;
          console.error('[useChannelSearch] Search failed:', err);
          setChannels([]);
          setError(err instanceof ConvexError && err.data === SEARCH_LIMIT ? 'limit' : 'failed');
        } finally {
          if (request === latestRef.current) setIsSearching(false);
        }
      }, 400);
    },
    [searchAction, clearResults]
  );

  return { channels, isSearching, error, search, clearResults };
}
