// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CreatorManager from '@/components/creators/CreatorManager';

const toastError = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({
  channels: [] as { channelId: string; channelTitle: string; thumbnailUrl: string }[],
  follow: vi.fn(),
}));

vi.mock('@/hooks/useChannelSearch', () => ({
  useChannelSearch: () => ({ channels: state.channels, isSearching: false, error: null, search: vi.fn(), clearResults: vi.fn() }),
}));
vi.mock('@/hooks/useCreators', () => ({
  useCreators: () => ({
    creators: [{ id: '1', channel_id: 'ch', channel_name: 'Ada', channel_thumbnail: null }],
    loading: false,
    followCreator: state.follow,
    unfollowCreator: async () => false,
    isFollowing: () => false,
  }),
}));
vi.mock('@/hooks/useCreatorLimit', () => ({
  useCreatorLimit: () => ({ limit: 3, limitReached: false,
  }),
}));
vi.mock('@/lib/auth/context', () => ({ useAuth: () => ({ tier: 'free' }) }));
vi.mock('@/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, locale: 'en' }) }));
vi.mock('@/components/frame/FeedLink', () => ({ FeedLink: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('convex/react', () => ({ useQuery: () => ({}) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: toastError } }));

const open = async () => {
  const user = userEvent.setup();
  render(<CreatorManager />);
  const button = screen.getByRole('button', { name: 'creators.unfollow Ada' });
  await user.click(button);
  return { user, button };
};

describe('unfollowing a creator', () => {
  it('says when it did not work', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'creators.unfollow' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('errors.unfollow'));
  });

  it('gives the focus back when cancelled', async () => {
    const { user, button } = await open();
    await user.click(screen.getByRole('button', { name: 'feed.cancel' }));
    await waitFor(() => expect(document.activeElement).toBe(button));
  });
});

describe('following from a search', () => {
  beforeEach(() => {
    state.channels = [{ channelId: 'new', channelTitle: 'Grace', thumbnailUrl: '' }];
  });

  it('keeps the words typed while the follow was on its way', async () => {
    let done: (followed: boolean) => void = () => {};
    state.follow.mockReturnValue(new Promise((resolve) => (done = resolve)));
    const user = userEvent.setup();
    render(<CreatorManager />);
    const field = screen.getByRole<HTMLInputElement>('textbox');
    await user.type(field, 'gr');
    await user.click(screen.getByRole('button', { name: 'feed.follow Grace' }));
    await user.type(field, 'ace');
    await act(async () => done(true));
    expect(field.value).toBe('grace');
    expect(document.activeElement).toBe(field);
  });
});
