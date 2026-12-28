import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CreatorsView } from './CreatorsView';
import { FOLLOWED as creators } from '@/stories/fixtures';

const channels = creators.map((c) => ({
  channelId: c.channel_id,
  channelTitle: c.channel_name,
  thumbnailUrl: c.channel_thumbnail ?? '',
  subscriberCount: '1200000',
  description: '',
  search: 'sci',
}));

const meta: Meta<typeof CreatorsView> = {
  title: 'screens/Creators',
  component: CreatorsView,
  parameters: { convex: { 'creators:list': [], 'creators:suggestedVideos': [] } },
  args: {
    query: '',
    channels: [],
    searching: false,
    searchError: null,
    creators,
    loading: false,
    stats: { [creators[0].channel_id]: { lastVideoAt: new Date().toISOString() } },
    limit: 3,
    followingId: null,
    isFollowing: () => false,
    onQueryChange: () => {},
    onFollow: async () => true,
    onUnfollow: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof CreatorsView>;

export const Followed: Story = {};
export const SomePaused: Story = {
  args: { creators: creators.map((c, i) => ({ ...c, paused: i === creators.length - 1 })), limit: 2 },
};
export const NobodyFollowed: Story = { args: { creators: [] } };
export const Loading: Story = { args: { creators: [], loading: true } };
export const Searching: Story = { args: { query: 'sci', searching: true } };
export const Results: Story = {
  args: { query: 'sci', channels, isFollowing: (id: string) => id === channels[0].channelId },
};
export const Following: Story = { args: { query: 'sci', channels, followingId: channels[0].channelId } };
export const NothingFound: Story = { args: { query: 'zzz' } };
export const SearchFailed: Story = { args: { query: 'sci', searchError: 'failed' } };
export const SearchLimit: Story = { args: { query: 'sci', searchError: 'limit' } };
