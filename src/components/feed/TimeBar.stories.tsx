import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TimeBar } from './TimeBar';

const meta: Meta<typeof TimeBar> = { title: 'feed/TimeBar', component: TimeBar };
export default meta;
type Story = StoryObj<typeof TimeBar>;

export const Known: Story = { args: { readingMinutes: 3, durationSeconds: 1260 } };
export const LongVideo: Story = { args: { readingMinutes: 4, durationSeconds: 9000 } };
export const UnknownLength: Story = { args: { readingMinutes: 3, durationSeconds: null } };
export const NoSummaryYet: Story = { args: { readingMinutes: null, durationSeconds: 1260 } };
