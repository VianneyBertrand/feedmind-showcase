import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PlayBadge } from './PlayBadge';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta<typeof PlayBadge> = { title: 'summary/PlayBadge', component: PlayBadge };
export default meta;

export const OnAThumbnail: StoryObj<typeof PlayBadge> = {
  render: () => (
    <span className="relative block aspect-video max-w-[256px] overflow-hidden rounded-lg bg-muted">
      <img src={VIDEO.thumbnail_url ?? ''} alt="" className="size-full object-cover" />
      <PlayBadge />
    </span>
  ),
};
