// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { ConvexError } from 'convex/values';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useChannelSearch } from '@/hooks/useChannelSearch';
import { SEARCH_LIMIT } from '../../convex/lib/errors';

const action = vi.hoisted(() => vi.fn());
vi.mock('convex/react', () => ({ useAction: () => action }));

beforeEach(() => {
  vi.useFakeTimers();
  action.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

const found = (title: string) => ({ channels: [{ channelId: title, channelTitle: title }] });
const wait = () => act(() => vi.advanceTimersByTimeAsync(400));

describe('useChannelSearch', () => {
  it('is searching from the first letter, so nothing is not said to be found', () => {
    const { result } = renderHook(() => useChannelSearch());
    act(() => result.current.search('ab'));
    expect(result.current.isSearching).toBe(true);
  });

  it('ignores a late answer to earlier words', async () => {
    let answerFirst: (value: unknown) => void = () => {};
    action.mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve))).mockResolvedValueOnce(found('second'));
    const { result } = renderHook(() => useChannelSearch());
    act(() => result.current.search('first'));
    await wait();
    act(() => result.current.search('second'));
    await wait();
    await act(async () => answerFirst(found('first')));
    expect(result.current.channels.map((c) => c.channelTitle)).toEqual(['second']);
    expect(result.current.isSearching).toBe(false);
  });

  it.each([
    [new ConvexError(SEARCH_LIMIT), 'limit'],
    [new Error('[CONVEX A(creators:search)] Server Error'), 'failed'],
  ])('names the failure without the server words', async (thrown, expected) => {
    action.mockRejectedValue(thrown);
    const { result } = renderHook(() => useChannelSearch());
    act(() => result.current.search('ab'));
    await wait();
    expect(result.current.error).toBe(expected);
  });
});
