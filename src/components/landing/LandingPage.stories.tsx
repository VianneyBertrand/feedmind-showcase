import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import LandingPage from './LandingPage';

const meta: Meta<typeof LandingPage> = {
  title: 'screens/Home',
  component: LandingPage,
  parameters: { layout: 'fullscreen', who: 'guest' },
};
export default meta;

export const Visitor: StoryObj<typeof LandingPage> = {};
