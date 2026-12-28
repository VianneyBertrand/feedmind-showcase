import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import FeedCreatorChips from './FeedCreatorChips';
import { CREATORS } from '@/stories/fixtures';

// Hidden from 1024px: the sidebar lists the creators there.
const meta: Meta<typeof FeedCreatorChips> = {
  title: 'feed/CreatorChips',
  component: FeedCreatorChips,
  args: { creators: CREATORS },
};
export default meta;
type Story = StoryObj<typeof FeedCreatorChips>;

export const Everyone: Story = { args: { activeCreatorId: null } };
export const OneChosen: Story = { args: { activeCreatorId: CREATORS[0].channel_id } };
