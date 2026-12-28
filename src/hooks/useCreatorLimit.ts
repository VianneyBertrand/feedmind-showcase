'use client';

import { useAuth } from '@/lib/auth/context';
import type { FollowedCreator } from '@/hooks/useCreators';
import { creatorLimitFor } from '../../convex/lib/tierLimits';

/**
 * Has this user followed as many creators as their plan allows?
 * Same count and same limits as `creators.follow`, which is what enforces them.
 */
export function useCreatorLimit(creators: Pick<FollowedCreator, 'is_popular'>[]) {
  const { tier } = useAuth();
  const limit = creatorLimitFor(tier);
  const followed = creators.filter((c) => !c.is_popular).length;
  return { limit, limitReached: followed >= limit };
}
