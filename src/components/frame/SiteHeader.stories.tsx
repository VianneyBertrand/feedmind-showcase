import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SiteHeader } from './SiteHeader';
import { SITE_TEXT } from './site';

const meta: Meta<typeof SiteHeader> = {
  title: 'frame/SiteHeader',
  component: SiteHeader,
  args: { width: SITE_TEXT },
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj<typeof SiteHeader>;

export const Visitor: Story = { parameters: { who: 'guest' } };
export const SignedIn: Story = {};
