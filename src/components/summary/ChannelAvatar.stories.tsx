import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ChannelAvatar } from './ChannelAvatar';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta<typeof ChannelAvatar> = {
  title: 'summary/ChannelAvatar',
  component: ChannelAvatar,
  args: { name: VIDEO.channel_name },
};
export default meta;
type Story = StoryObj<typeof ChannelAvatar>;

export const Picture: Story = { args: { src: VIDEO.channel_thumbnail } };
export const NoPicture: Story = { args: { src: null } };
