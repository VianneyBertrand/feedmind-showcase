'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from 'convex/react';
import { toast } from 'sonner';
import { api } from '../../../convex/_generated/api';
import { CreatorsView } from '@/components/creators/CreatorsView';
import { useAuth } from '@/lib/auth/context';
import { useChannelSearch } from '@/hooks/useChannelSearch';
import { useCreatorLimit } from '@/hooks/useCreatorLimit';
import { useCreators, type FollowedCreator } from '@/hooks/useCreators';
import { useTranslation } from '@/lib/i18n';
import type { YouTubeChannelResult } from '@/types/youtube';

/**
 * Everything about followed creators, on one page at every size. It was a
 * popover on computers and a separate page on phones, each with its own search,
 * its own avatar and its own idea of what "remove" asks.
 */
export default function CreatorManager() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tier } = useAuth();
  const { creators, loading, unfollowCreator, followCreator, isFollowing } = useCreators();
  const { channels, isSearching, error, search, clearResults } = useChannelSearch();
  const stats = useQuery(api.creators.stats, {}) ?? {};
  const [query, setQuery] = useState('');
  const queryRef = useRef(query);
  const [followingId, setFollowingId] = useState<string | null>(null);
  const { limit, limitReached } = useCreatorLimit(creators);

  const handleQueryChange = (value: string) => {
    queryRef.current = value;
    setQuery(value);
    if (value.trim()) search(value);
    else clearResults();
  };

  /** True once the results have given way to the list. */
  const handleFollow = async (channel: YouTubeChannelResult) => {
    const asked = queryRef.current;
    if (limitReached) {
      // The plans are written for someone on the free one. A Pro user is told
      // the limit instead: Premium is offered in the settings.
      if (tier === 'free') router.push('/pricing?reason=creators');
      else toast.error(t('creators.limitReached', { count: limit }));
      return false;
    }

    setFollowingId(channel.channelId);
    const followed = await followCreator(channel.channelId, channel.search);
    setFollowingId(null);
    if (followed) {
      toast.success(t('creators.followSuccess', { name: channel.channelTitle }), {
        description: t('creators.followDescription'),
      });
      // Back to the list, where the new creator now shows, unless other words
      // are being typed by now.
      if (queryRef.current !== asked) return false;
      handleQueryChange('');
      return true;
    }
    toast.error(t('errors.follow'));
    return false;
  };

  const handleUnfollow = async (creator: FollowedCreator) => {
    if (!(await unfollowCreator(creator.id))) toast.error(t('errors.unfollow', { name: creator.channel_name }));
  };

  return (
    <CreatorsView
      query={query}
      onQueryChange={handleQueryChange}
      channels={channels}
      searching={isSearching}
      searchError={error}
      creators={creators}
      loading={loading}
      stats={stats}
      limit={limit}
      followingId={followingId}
      isFollowing={isFollowing}
      onFollow={handleFollow}
      onUnfollow={handleUnfollow}
    />
  );
}
