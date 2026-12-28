import type { FeedAction, FeedVideo } from '@/hooks/useFeed';

/**
 * Patches one video within a results array by `video_id` — pure, no React.
 *
 * Used by `useSemanticSearch`'s `patchResult`: search results are a snapshot
 * of a past search action's response, not a reactive `useQuery` like the
 * feed grid — nothing else refreshes this array after a mutation, so a
 * successful action must patch it explicitly or the tile never repaints.
 */
export function patchVideoInList<T extends { video_id: string }>(
  list: T[],
  videoId: string,
  partial: Partial<T>,
): T[] {
  return list.map((video) => (video.video_id === videoId ? { ...video, ...partial } : video));
}

/**
 * Mirrors convex/feedStatus.ts's `setAction` semantics exactly: `favorite`
 * TOGGLES the existing value, every other action sets a FIXED status. A
 * local patch that disagrees with what the mutation actually does is worse
 * than no patch at all — it would show a tile in a state the server doesn't
 * hold.
 */
const STATUS_BY_ACTION: Partial<Record<FeedAction, FeedVideo['status']>> = {
  later: 'later',
  ignore: 'ignored',
  summarize: 'summarized',
  reset: 'new',
};

export function computeSearchActionPatch(
  action: FeedAction,
  current: Pick<FeedVideo, 'is_favorite'> | undefined,
): Partial<FeedVideo> {
  if (action === 'favorite') {
    return { is_favorite: !(current?.is_favorite ?? false) };
  }
  return { status: STATUS_BY_ACTION[action] ?? 'new' };
}
