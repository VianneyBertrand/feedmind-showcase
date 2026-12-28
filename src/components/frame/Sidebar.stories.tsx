import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DemoSidebar, Sidebar } from './Sidebar';
import { CREATOR_ROWS } from '@/stories/fixtures';

// Hidden under 1024px: the tab bar takes over there.
const meta: Meta = {
  title: 'frame/Sidebar',
  parameters: { layout: 'fullscreen', convex: { 'creators:list': CREATOR_ROWS, 'feedStatus:countFavorites': 4 } },
  decorators: [(Story) => <div className="max-w-[264px]">{Story()}</div>],
};
export default meta;

export const SignedIn: StoryObj = { render: () => <Sidebar view={{ kind: 'all' }} onSettings={false} /> };
export const OnSettings: StoryObj = { render: () => <Sidebar view={null} onSettings /> };
export const Visitor: StoryObj = { render: () => <DemoSidebar view={{ kind: 'all' }} /> };
