'use client';

import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useAction } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';

// Preserve existing interface (snake_case) for component compatibility
export interface FollowedCreator {
  id: string;
  user_id: string;
  channel_id: string;
  channel_name: string;
  channel_thumbnail: string | null;
  tag_id: string | null;
  subscriber_count: number | null;
  created_at: string;
  is_popular?: boolean;
  /** Not covered by the plan any more: no automatic summary, not in the email. */
  paused?: boolean;
}

function mapCreator(doc: Record<string, unknown>): FollowedCreator {
  return {
    id: doc._id as string,
    user_id: doc.userId as string,
    channel_id: doc.channelId as string,
    channel_name: doc.channelName as string,
    channel_thumbnail: (doc.channelThumbnail as string) ?? null,
    tag_id: (doc.tagId as string) ?? null,
    subscriber_count: (doc.subscriberCount as number) ?? null,
    created_at: new Date(doc._creationTime as number).toISOString(),
    is_popular: doc.isPopular as boolean,
    paused: doc.paused as boolean,
  };
}

export function useCreators() {
  const rawCreators = useQuery(api.creators.list);
  const followMutation = useMutation(api.creators.follow);
  const unfollowMutation = useMutation(api.creators.unfollow);
  const fetchVideosAction = useAction(api.creators.fetchNewCreatorVideos);

  const [error, setError] = useState<string | null>(null);

  // Memoised on the query result: a fresh array on every render made
  // `isFollowing` a new function on every render too.
  const creators: FollowedCreator[] = useMemo(
    () => (rawCreators ? rawCreators.map(mapCreator) : []),
    [rawCreators]
  );
  const loading = rawCreators === undefined;

  const fetchCreators = useCallback(async () => {
    // No-op: Convex useQuery is reactive
  }, []);

  const followCreator = useCallback(
    async (
      channelId: string,
      /** The words the channel was found with. The demo creators need none. */
      search?: string
    ): Promise<boolean> => {
      setError(null);
      try {
        await followMutation({ channelId, search });
        // Fetch RSS videos in background so they appear in feed. Best-effort:
        // the follow itself succeeded, and the RSS cron picks the channel up
        // on its next run anyway; log so a systematic failure is visible.
        fetchVideosAction({ channelId }).catch((err) => {
          console.error('[useCreators] fetchNewCreatorVideos failed:', err);
        });
        return true;
      } catch (err) {
        console.error('[useCreators] follow failed:', err);
        setError(err instanceof Error ? err.message : 'Failed to follow creator.');
        return false;
      }
    },
    [followMutation, fetchVideosAction]
  );

  const unfollowCreator = useCallback(
    async (creatorId: string): Promise<boolean> => {
      setError(null);
      try {
        await unfollowMutation({ id: creatorId as Id<"followedCreators"> });
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to unfollow creator.');
        return false;
      }
    },
    [unfollowMutation]
  );

  const isFollowing = useCallback(
    (channelId: string): boolean => creators.some((c) => c.channel_id === channelId),
    [creators]
  );

  return { creators, loading, error, fetchCreators, followCreator, unfollowCreator, isFollowing };
}
