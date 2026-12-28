import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TabBar } from './TabBar';

// Hidden from 1024px: the sidebar takes over there.
const meta: Meta<typeof TabBar> = { title: 'frame/TabBar', component: TabBar, parameters: { layout: 'fullscreen' } };
export default meta;
type Story = StoryObj<typeof TabBar>;

export const OnFeed: Story = { args: { view: { kind: 'all' }, page: null } };
export const OnSettings: Story = { args: { view: null, page: 'settings' } };
