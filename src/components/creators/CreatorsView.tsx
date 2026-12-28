'use client';

import { useRef, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { ChannelResults } from '@/components/creators/ChannelResults';
import { CreatorRowsSkeleton } from '@/components/creators/CreatorRowList';
import { FollowedList } from '@/components/creators/FollowedList';
import { SuggestedCreators } from '@/components/creators/SuggestedCreators';
import { EmptyState } from '@/components/frame/EmptyState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import type { ChannelSearchError } from '@/hooks/useChannelSearch';
import type { FollowedCreator } from '@/hooks/useCreators';
import { useTranslation } from '@/lib/i18n';
import type { YouTubeChannelResult } from '@/types/youtube';

export interface CreatorsViewProps {
  query: string;
  onQueryChange: (value: string) => void;
  channels: YouTubeChannelResult[];
  searching: boolean;
  searchError: ChannelSearchError | null;
  creators: FollowedCreator[];
  loading: boolean;
  stats: React.ComponentProps<typeof FollowedList>['stats'];
  limit: number;
  followingId: string | null;
  isFollowing: (channelId: string) => boolean;
  /** True once the list is back with the creator in it. */
  onFollow: (channel: YouTubeChannelResult) => Promise<boolean>;
  onUnfollow: (creator: FollowedCreator) => void;
}

/** Search and follow at the top, the current list below, at every size. */
export function CreatorsView({
  query, onQueryChange, channels, searching, searchError, creators, loading, stats, limit,
  followingId, isFollowing, onFollow, onUnfollow,
}: CreatorsViewProps) {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState<FollowedCreator | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const confirmedRef = useRef(false);

  const showResults = query.trim().length > 0;
  const nothing = showResults && !searching && !searchError && channels.length === 0;

  // The button that was pressed goes away with its row: the list takes over,
  // not the field, which would open a phone's keyboard.
  const focusList = () => listRef.current?.focus({ preventScroll: true });

  const follow = async (channel: YouTubeChannelResult) => {
    if (await onFollow(channel)) focusList();
  };

  const status = showResults
    ? searching
      ? t('feed.searching')
      : nothing
        ? t('feed.noChannelsFound')
        : searchError
          ? ''
          : t('creators.resultsCount', { count: channels.length })
    : loading
      ? t('creators.loading')
      : '';

  return (
    <>
      <div className="relative mb-xl">
        <Search className="absolute top-1/2 left-md size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="text"
          aria-label={t('feed.addCreator')}
          placeholder={t('feed.searchPlaceholder')}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="px-xxl"
        />
        {searching && (
          <Loader2
            aria-hidden="true"
            className="absolute top-1/2 right-md -mt-2.5 size-5 animate-spin text-muted-foreground"
          />
        )}
      </div>
      <p role="status" className="sr-only">{status}</p>

      {showResults && searchError && (
        <p role="alert" className="mb-lg text-body-lg text-destructive">
          {searchError === 'limit' ? t('creators.searchLimit') : t('errors.search')}
        </p>
      )}

      <div
        ref={listRef}
        tabIndex={-1}
        role="group"
        aria-label={t('feed.yourCreators')}
        className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {showResults ? (
          searching ? (
            <CreatorRowsSkeleton />
          ) : channels.length > 0 ? (
            <ChannelResults channels={channels} followingId={followingId} isFollowing={isFollowing} onFollow={follow} />
          ) : (
            nothing && <EmptyState title={t('feed.noChannelsFound')} description={t('feed.noChannelsFoundHint')} />
          )
        ) : loading ? (
          <CreatorRowsSkeleton />
        ) : creators.length === 0 ? (
          <SuggestedCreators title={t('creators.suggestions')} onFollowed={focusList} />
        ) : (
          <FollowedList creators={creators} stats={stats} limit={limit} onUnfollow={setLeaving} />
        )}
      </div>

      <AlertDialog open={!!leaving} onOpenChange={(open) => { if (!open) setLeaving(null); }}>
        <AlertDialogContent
          size="sm"
          onCloseAutoFocus={(e) => {
            if (!confirmedRef.current) return;
            confirmedRef.current = false;
            e.preventDefault();
            focusList();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('creators.unfollowTitle', { name: leaving?.channel_name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>{t('creators.unfollowDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('feed.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmedRef.current = true;
                if (leaving) onUnfollow(leaving);
              }}
            >
              {t('creators.unfollow')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
