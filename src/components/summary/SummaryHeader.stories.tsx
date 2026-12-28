import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SummaryHeader } from './SummaryHeader';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta<typeof SummaryHeader> = {
  title: 'summary/SummaryHeader',
  component: SummaryHeader,
  args: {
    title: VIDEO.title,
    creator: VIDEO.channel_name,
    creatorAvatarUrl: VIDEO.channel_thumbnail,
    videoId: VIDEO.video_id,
    thumbnailUrl: VIDEO.thumbnail_url,
    readingMinutes: VIDEO.reading_minutes,
    durationSeconds: VIDEO.duration_seconds,
    renderTitle: ({ className, children }) => <h1 className={className}>{children}</h1>,
  },
};
export default meta;
type Story = StoryObj<typeof SummaryHeader>;

export const WithVideo: Story = {};
export const BesideTheVideo: Story = { args: { showVideo: false } };
export const UnknownLength: Story = { args: { durationSeconds: null } };
