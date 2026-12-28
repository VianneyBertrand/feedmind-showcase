'use client';

import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useAction } from 'convex/react';
import { ConvexError } from 'convex/values';
import { toast } from 'sonner';
import { api } from '../../convex/_generated/api';
import { ALREADY_FOLLOWING, SEARCH_LIMIT } from '../../convex/lib/errors';
import { CREATOR_LIMITS } from '../../convex/lib/tierLimits';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

/** What the onboarding does; the page itself only lays it out. */

interface SelectedCreator {
  channelId: string;
  name: string;
  thumbnail?: string;
  /** The words it was found with: following it needs them. */
  search: string;
}

export type Onboarding = ReturnType<typeof useOnboarding>;

export function useOnboarding() {
  const router = useRouter();
  const { t } = useTranslation();
  const { user, isGuest, loading: authLoading } = useAuth();

  const followMutation = useMutation(api.creators.follow);
  const fetchVideosAction = useAction(api.creators.fetchNewCreatorVideos);
  const setDigestMutation = useMutation(api.digest.setPreferences);
  const completeOnboarding = useMutation(api.users.completeOnboarding);
  const searchAction = useAction(api.creators.search);

  const [step, setCurrentStep] = useState<'creators' | 'digest'>('creators');
  const [stepChanged, setStepChanged] = useState(false);
  /** True when the last search came back empty: an empty list alone says nothing. */
  const [noResults, setNoResults] = useState(false);
  /** True when everything the last search found is in the selection already. */
  const [alreadyChosen, setAlreadyChosen] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [selectedCreators, setSelectedCreators] = useState<SelectedCreator[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SelectedCreator[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [digestHour, setDigestHour] = useState(8);
  const [digestEnabled, setDigestEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Number of the search whose answer is still wanted: an older one is dropped. */
  const searchRef = useRef(0);

  // Redirect guests to login
  useEffect(() => {
    if (!authLoading && isGuest) {
      router.push('/login');
    }
  }, [authLoading, isGuest, router]);

  // Cleanup search timeout on unmount
  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);

  // Set for O(1) lookup when filtering search results (js-set-map-lookups)
  const selectedIds = useMemo(
    () => new Set(selectedCreators.map((c) => c.channelId)),
    [selectedCreators]
  );

  const setStep = useCallback((next: 'creators' | 'digest') => {
    setCurrentStep(next);
    setStepChanged(true);
  }, []);

  const handleSearch = useCallback(
    (query: string) => {
      setSearchQuery(query);
      setNoResults(false);
      setAlreadyChosen(false);
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      const current = ++searchRef.current;

      if (!query.trim()) {
        setSearchResults([]);
        setIsSearching(false);
        return;
      }

      searchTimeoutRef.current = setTimeout(async () => {
        setIsSearching(true);
        try {
          const search = query.trim();
          const result = await searchAction({ query: search });
          if (current !== searchRef.current) return;
          const channels = result.channels
            .filter((c) => !selectedIds.has(c.channelId))
            .map((c) => ({
              channelId: c.channelId,
              name: c.channelTitle,
              thumbnail: c.thumbnailUrl || undefined,
              search,
            }));
          setSearchResults(channels);
          setNoResults(result.channels.length === 0);
          setAlreadyChosen(result.channels.length > 0 && channels.length === 0);
        } catch (err) {
          console.error('[useOnboarding] Creator search failed:', err);
          if (current !== searchRef.current) return;
          setSearchResults([]);
          const spent = err instanceof ConvexError && err.data === SEARCH_LIMIT;
          toast.error(t(spent ? 'creators.searchLimit' : 'errors.search'));
        } finally {
          if (current === searchRef.current) setIsSearching(false);
        }
      }, 400);
    },
    [searchAction, selectedIds, t]
  );

  const addCreator = useCallback(
    (creator: SelectedCreator) => {
      if (selectedCreators.length >= CREATOR_LIMITS.free) return;
      if (selectedIds.has(creator.channelId)) return;
      // The search is over: nothing still on its way may bring the list back.
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
      searchRef.current++;
      setIsSearching(false);
      setSelectedCreators((prev) => [...prev, creator]);
      setSearchResults((prev) => prev.filter((c) => c.channelId !== creator.channelId));
      setSearchQuery('');
    },
    [selectedCreators.length, selectedIds]
  );

  const removeCreator = useCallback((channelId: string) => {
    setSelectedCreators((prev) => prev.filter((c) => c.channelId !== channelId));
  }, []);

  const handleSubmit = useCallback(async () => {
    if (selectedCreators.length === 0) return;
    setSubmitting(true);
    setSubmitFailed(false);

    try {
      // Follow creators + set digest in parallel (async-parallel)
      const followPromises = selectedCreators.map((c) =>
        followMutation({ channelId: c.channelId, search: c.search }).catch((err) => {
          // New accounts are seeded with a few popular creators, so picking one
          // of them is normal: already followed is the result we wanted.
          if (err instanceof ConvexError && err.data === ALREADY_FOLLOWING) return;
          throw err;
        })
      );

      const digestPromise = digestEnabled
        ? setDigestMutation({
            enabled: true,
            sendHour: digestHour,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          })
        : Promise.resolve();

      await Promise.all([...followPromises, digestPromise]);

      // Fetch videos in background — don't block onboarding
      for (const c of selectedCreators) {
        fetchVideosAction({ channelId: c.channelId }).catch((err) => {
          // Best-effort: the follow succeeded and the RSS cron fetches the
          // channel on its next run; logged so a systematic failure shows.
          console.error('[useOnboarding] fetchNewCreatorVideos failed:', err);
        });
      }

      await completeOnboarding();
      router.push('/');
    } catch (err) {
      console.error('[useOnboarding] Error:', err);
      setSubmitFailed(true);
      setSubmitting(false);
    }
  }, [
    selectedCreators, digestEnabled, digestHour,
    followMutation, fetchVideosAction, setDigestMutation, completeOnboarding, router,
  ]);

  const skip = useCallback(async () => {
    setSkipping(true);
    try {
      await completeOnboarding();
      router.push('/');
    } catch (err) {
      console.error('[useOnboarding] Skipping failed:', err);
      toast.error(t('errors.save'));
      setSkipping(false);
    }
  }, [completeOnboarding, router, t]);

  return {
    user,
    pending: authLoading || isGuest,
    step,
    setStep,
    stepChanged,
    noResults,
    alreadyChosen,
    skipping,
    selectedCreators,
    searchQuery,
    searchResults,
    isSearching,
    full: selectedCreators.length >= CREATOR_LIMITS.free,
    handleSearch,
    addCreator,
    removeCreator,
    digestHour,
    setDigestHour,
    digestEnabled,
    setDigestEnabled,
    submitting,
    submitFailed,
    handleSubmit,
    skip,
  };
}
