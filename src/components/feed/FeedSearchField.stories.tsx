import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import FeedSearchField from './FeedSearchField';

const meta: Meta<typeof FeedSearchField> = {
  title: 'feed/SearchField',
  component: FeedSearchField,
  args: { onQueryChange: () => {}, onClear: () => {}, searching: false, query: '' },
};
export default meta;
type Story = StoryObj<typeof FeedSearchField>;

export const Empty: Story = {};
export const Filled: Story = { args: { query: 'cerveau' } };
export const Searching: Story = { args: { query: 'cerveau', searching: true } };
