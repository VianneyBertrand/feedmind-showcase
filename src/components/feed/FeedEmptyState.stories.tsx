import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import FeedEmptyState from './FeedEmptyState';
import { CREATOR_ROWS } from '@/stories/fixtures';

const noSuggestions = { 'creators:suggestedVideos': [] };

const meta: Meta<typeof FeedEmptyState> = {
  title: 'screens/Feed empty',
  component: FeedEmptyState,
  args: { view: { kind: 'all' } },
  parameters: { convex: { 'creators:list': [], ...noSuggestions } },
};
export default meta;
type Story = StoryObj<typeof FeedEmptyState>;

export const NobodyFollowed: Story = {};
export const NothingPublished: Story = { parameters: { convex: { 'creators:list': CREATOR_ROWS, ...noSuggestions } } };
export const AddressNotChecked: Story = {
  parameters: { who: 'unverified', convex: { 'creators:list': CREATOR_ROWS, ...noSuggestions } },
};
export const OneCreatorWithoutVideo: Story = {
  args: { view: { kind: 'creator', channelId: CREATOR_ROWS[0].channelId } },
  parameters: { convex: { 'creators:list': CREATOR_ROWS, ...noSuggestions } },
};
export const NotFollowedAnyMore: Story = { args: { view: { kind: 'creator', channelId: 'gone' } } };
export const NoFavorites: Story = { args: { view: { kind: 'favorites' } } };
export const Loading: Story = { parameters: { convex: {} } };
