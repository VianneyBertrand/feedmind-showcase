import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import FeedVideoCardVisual from './FeedVideoCardVisual';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta<typeof FeedVideoCardVisual> = {
  title: 'feed/VideoRow',
  component: FeedVideoCardVisual,
  args: { video: VIDEO, onPlay: () => {}, onOpen: () => {} },
};
export default meta;
type Story = StoryObj<typeof FeedVideoCardVisual>;

const waiting = (summary_state: 'processing' | 'failed' | 'onRequest') => ({
  ...VIDEO,
  takeaway: null,
  reading_minutes: null,
  summary_state,
});

export const Ready: Story = {};
export const ReadAndFavorite: Story = { args: { video: { ...VIDEO, status: 'summarized', is_favorite: true } } };
export const Processing: Story = { args: { video: waiting('processing') } };
export const Failed: Story = { args: { video: waiting('failed') } };
export const OnRequest: Story = { args: { video: waiting('onRequest') } };
export const NeedsEmailCheck: Story = { args: { video: waiting('processing'), needsEmailCheck: true } };
export const NoThumbnail: Story = { args: { video: { ...VIDEO, thumbnail_url: null } } };
