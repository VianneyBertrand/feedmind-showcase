import { describe, it, expect } from 'vitest';
import { patchVideoInList, computeSearchActionPatch } from '@/lib/feed/searchResultPatch';
import type { FeedVideo } from '@/hooks/useFeed';

/**
 * Finding: search-result tiles never repaint after an action, because
 * useSemanticSearch's `results` is plain local state (set only from the
 * search action's response), not a reactive useQuery like the feed grid.
 * These cover the pure logic behind the fix — patching the local array, and
 * computing a patch that agrees with what convex/feedStatus.ts's setAction
 * actually does — without needing to render the hook or the component.
 */

function makeVideo(overrides: Partial<FeedVideo> = {}): FeedVideo {
  return {
    id: 'convex-id-1',
    channel_id: 'ch-1',
    video_id: 'vid-1',
    title: 'A video',
    published_at: '2026-07-01T10:00:00+00:00',
    thumbnail_url: null,
    type: null,
    channel_name: 'Chan',
    channel_thumbnail: null,
    tag_name: null,
    status: 'new',
    is_favorite: false,
    takeaway: null,
    summary_state: 'ready',
    ...overrides,
  };
}

describe('patchVideoInList', () => {
  it('patches the video matching video_id, leaving others untouched', () => {
    const list = [
      makeVideo({ video_id: 'vid-1', is_favorite: false }),
      makeVideo({ video_id: 'vid-2', is_favorite: false }),
    ];

    const patched = patchVideoInList(list, 'vid-1', { is_favorite: true });

    expect(patched.find((v) => v.video_id === 'vid-1')?.is_favorite).toBe(true);
    expect(patched.find((v) => v.video_id === 'vid-2')?.is_favorite).toBe(false);
  });

  it('leaves the list unchanged (values) when the videoId has no match', () => {
    const list = [makeVideo({ video_id: 'vid-1', status: 'new' })];

    const patched = patchVideoInList(list, 'nope', { status: 'later' });

    expect(patched).toEqual(list);
  });

  it('merges the partial rather than replacing the whole object', () => {
    const list = [makeVideo({ video_id: 'vid-1', title: 'Keep me', status: 'new' })];

    const patched = patchVideoInList(list, 'vid-1', { status: 'later' });

    expect(patched[0].title).toBe('Keep me');
    expect(patched[0].status).toBe('later');
  });
});

describe('computeSearchActionPatch', () => {
  it("toggles is_favorite off when the current tile is favorited (mirrors setAction's toggle)", () => {
    const patch = computeSearchActionPatch('favorite', { is_favorite: true });
    expect(patch).toEqual({ is_favorite: false });
  });

  it('toggles is_favorite on when the current tile is not favorited', () => {
    const patch = computeSearchActionPatch('favorite', { is_favorite: false });
    expect(patch).toEqual({ is_favorite: true });
  });

  it('treats a missing current row as not-favorited (favorite -> true), matching setAction inserting isFavorite: true for a fresh row', () => {
    const patch = computeSearchActionPatch('favorite', undefined);
    expect(patch).toEqual({ is_favorite: true });
  });

  it.each([
    ['later', 'later'],
    ['ignore', 'ignored'],
    ['summarize', 'summarized'],
    ['reset', 'new'],
  ] as const)('sets a fixed status for %s, matching setAction statusMap', (action, expectedStatus) => {
    const patch = computeSearchActionPatch(action, { is_favorite: false });
    expect(patch).toEqual({ status: expectedStatus });
  });
});
