import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import NotFound from './not-found';

const meta: Meta<typeof NotFound> = {
  title: 'screens/Page not found',
  component: NotFound,
  parameters: { layout: 'fullscreen', who: 'guest' },
};
export default meta;

export const Missing: StoryObj<typeof NotFound> = {};
