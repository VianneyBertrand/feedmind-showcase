import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SearchResults } from './SearchResults';
import { VIDEOS } from '@/stories/fixtures';

const meta: Meta<typeof SearchResults> = {
  title: 'screens/Search',
  component: SearchResults,
  args: {
    query: 'everest',
    active: true,
    searching: false,
    results: [],
    degraded: false,
    truncated: false,
    failed: false,
    setQuery: () => {},
    clear: () => {},
    onAction: async () => true,
  },
};
export default meta;
type Story = StoryObj<typeof SearchResults>;

export const Start: Story = { args: { query: '', active: false } };
export const Searching: Story = { args: { searching: true } };
export const Results: Story = { args: { results: VIDEOS.slice(0, 2) } };
export const TooManyResults: Story = { args: { results: VIDEOS, truncated: true } };
export const NothingFound: Story = {};
export const Failed: Story = { args: { failed: true } };
export const PartlyWorking: Story = { args: { degraded: true, results: VIDEOS.slice(0, 1) } };
