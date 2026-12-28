import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OnboardingView } from './OnboardingView';
import { CREATORS } from '@/stories/fixtures';

const [first, second, third] = CREATORS.map((c) => ({
  channelId: c.channel_id,
  name: c.channel_name,
  thumbnail: c.channel_thumbnail ?? undefined,
  search: 'a',
}));

const nothing = () => {};

const meta: Meta<typeof OnboardingView> = {
  title: 'screens/Onboarding',
  component: OnboardingView,
  parameters: { layout: 'fullscreen' },
  args: {
    online: true,
    pending: false,
    user: { id: 'story', email: 'camille@example.com', emailVerified: true },
    step: 'creators',
    stepChanged: false,
    selectedCreators: [],
    searchQuery: '',
    searchResults: [],
    isSearching: false,
    noResults: false,
    alreadyChosen: false,
    full: false,
    digestHour: 8,
    digestEnabled: true,
    submitting: false,
    submitFailed: false,
    skipping: false,
    setStep: nothing,
    handleSearch: nothing,
    addCreator: nothing,
    removeCreator: nothing,
    setDigestHour: nothing,
    setDigestEnabled: nothing,
    handleSubmit: async () => {},
    skip: async () => {},
  },
};
export default meta;
type Story = StoryObj<typeof OnboardingView>;

export const Loading: Story = { args: { pending: true } };
export const Start: Story = {};
export const Searching: Story = { args: { searchQuery: 'ino', isSearching: true } };
export const Results: Story = { args: { searchQuery: 'ino', searchResults: [first, second, third] } };
export const NothingFound: Story = { args: { searchQuery: 'zzzz', noResults: true } };
export const FoundOnlyChosen: Story = { args: { searchQuery: 'ino', selectedCreators: [first], alreadyChosen: true } };
export const OneChosen: Story = { args: { selectedCreators: [first] } };
export const AllChosen: Story = { args: { selectedCreators: [first, second, third], full: true } };
export const Skipping: Story = { args: { skipping: true } };
export const Offline: Story = { args: { online: false, searchQuery: 'ino', isSearching: true } };
export const DailyEmail: Story = { args: { step: 'digest' } };
export const DailyEmailOff: Story = { args: { step: 'digest', digestEnabled: false } };
export const AddressNotChecked: Story = {
  args: { step: 'digest', user: { id: 'story', email: 'camille@example.com', emailVerified: false } },
};
export const Submitting: Story = { args: { step: 'digest', submitting: true } };
export const Failed: Story = { args: { step: 'digest', submitFailed: true } };
