import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FeedView } from './FeedView';
import { FOLLOWED as creators, VIDEOS } from '@/stories/fixtures';

const meta: Meta<typeof FeedView> = {
  title: 'screens/Feed',
  component: FeedView,
  args: { view: { kind: 'all' }, videos: VIDEOS, creators, loadingMore: false, onAction: async () => true },
};
export default meta;
type Story = StoryObj<typeof FeedView>;

export const Everyone: Story = {};
export const OneCreator: Story = {
  args: {
    view: { kind: 'creator', channelId: creators[0].channel_id },
    videos: VIDEOS.filter((v) => v.channel_id === creators[0].channel_id),
  },
};
export const Favorites: Story = { args: { view: { kind: 'favorites' } } };
export const Loading: Story = { args: { videos: [] } };
export const LoadingMore: Story = { args: { loadingMore: true } };
