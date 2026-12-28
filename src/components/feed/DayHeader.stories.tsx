import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DayHeader } from './day-groups';
import { groupByDay } from '@/lib/feed/time';
import { VIDEOS } from '@/stories/fixtures';

const [today] = groupByDay(VIDEOS);

const meta: Meta<typeof DayHeader> = { title: 'feed/DayHeader', component: DayHeader };
export default meta;
type Story = StoryObj<typeof DayHeader>;

export const Today: Story = { args: { day: today } };
export const Older: Story = { args: { day: { ...today, date: null } } };
export const NoSummaries: Story = {
  args: { day: { ...today, videos: today.videos.map((v) => ({ ...v, reading_minutes: null })) } },
};
