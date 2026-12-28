'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { mapVideo, type FeedVideo } from '@/hooks/useFeed';
import { patchVideoInList } from '@/lib/feed/searchResultPatch';

const MIN_LENGTH = 3;
const DEBOUNCE_MS = 300;

/**
 * Client state for feed search.
 *
 * Not a reactive query: ctx.vectorSearch only runs in a Convex action, so
 * results are fetched imperatively and held here rather than flowing from
 * useQuery like the rest of the feed.
 */
export function useSemanticSearch() {
  const search = useAction(api.search.semantic);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FeedVideo[]>([]);
  const [searching, setSearching] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [failed, setFailed] = useState(false);

  // Guards against an earlier slow response overwriting a later fast one.
  const requestIdRef = useRef(0);

  const active = query.trim().length >= MIN_LENGTH;

  useEffect(() => {
    if (!active) {
      setResults([]);
      setSearching(false);
      setDegraded(false);
      setTruncated(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const res = await search({ query });
        if (requestId !== requestIdRef.current) return;
        setResults((res.videos as Record<string, unknown>[]).map(mapVideo));
        setDegraded(!!res.degraded);
        setTruncated(!!res.truncated);
        setFailed(false);
      } catch (err) {
        // The screen says the search failed; the cause is for the console.
        console.error('[useSemanticSearch] Search failed:', err);
        if (requestId === requestIdRef.current) {
          setResults([]);
          setDegraded(false);
          setTruncated(false);
          setFailed(true);
        }
      } finally {
        if (requestId === requestIdRef.current) setSearching(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query, active, search]);

  const clear = useCallback(() => {
    requestIdRef.current++;
    setQuery('');
    setResults([]);
    setSearching(false);
    setDegraded(false);
    setTruncated(false);
    setFailed(false);
  }, []);

  /**
   * Patches one result in place after a feed action succeeds server-side.
   *
   * `results` is plain local state set only from the search action's
   * response — unlike the feed grid (a reactive `useQuery`), nothing
   * re-fetches it after a mutation. Without this, favouriting / marking
   * later / ignoring / summarising from a search result tile mutates Convex
   * but the tile itself never repaints.
   */
  const patchResult = useCallback((videoId: string, partial: Partial<FeedVideo>) => {
    setResults((prev) => patchVideoInList(prev, videoId, partial));
  }, []);

  return { query, setQuery, results, searching, degraded, truncated, failed, active, clear, patchResult };
}
