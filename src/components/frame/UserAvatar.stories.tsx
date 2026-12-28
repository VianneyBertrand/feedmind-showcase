import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { UserAvatar } from './UserAvatar';
import { VIDEO } from '@/stories/fixtures';

const meta: Meta<typeof UserAvatar> = { title: 'frame/UserAvatar', component: UserAvatar };
export default meta;
type Story = StoryObj<typeof UserAvatar>;

export const Initials: Story = { args: { user: { email: 'camille@example.com', name: 'Camille Martin' } } };
export const Picture: Story = {
  args: { user: { email: 'camille@example.com', image: VIDEO.channel_thumbnail ?? undefined } },
};
